pub mod update_checker;

use std::sync::OnceLock;

use serde::Deserialize;
use tauri::{AppHandle, Manager};

// Custom 2-channel updater (fork by nevzery): Codeberg + GitLab releases,
// replacing the original Tauri updater plugin. The HTTP client is a
// process-wide static (same pattern as update_checker::fetch_changelog)
// instead of Tauri-managed state.
static HTTP_CLIENT: OnceLock<reqwest::Client> = OnceLock::new();

fn http_client() -> reqwest::Client {
    HTTP_CLIENT.get_or_init(reqwest::Client::new).clone()
}

use crate::error::{AppError, AppResult};

#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CheckUpdateResult {
    pub current_version: String,
    pub latest_version: String,
    pub update_available: bool,
    pub channel: String,
}

#[derive(Clone)]
struct Channel {
    name: &'static str,
    api_url: &'static str,
}

// Primary hosting is Codeberg; GitLab is the mirror/fallback channel.
// Channels are tried in order, for both the update check and the download.
const CHANNELS: [Channel; 2] = [
    Channel {
        name: "Codeberg",
        api_url: "https://codeberg.org/api/v1/repos/nevzery/Blur-AutoClicker-by-nevzery/releases/latest",
    },
    Channel {
        name: "GitLab",
        api_url: "https://gitlab.com/api/v4/projects/n3vzery%2FBlur-AutoClicker-by-nevzery/releases/permalink/latest",
    },
];

const DOWNLOAD_TIMEOUT: std::time::Duration = std::time::Duration::from_secs(600);

fn is_installer_name(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    lower.starts_with("blurautoclicker_by_nevzery") && lower.ends_with("setup.exe")
}

fn strip_v(version: &str) -> &str {
    version.trim_start_matches('v')
}

fn is_update_available(remote: &str, local: &str) -> bool {
    let r_ver = strip_v(remote);
    let l_ver = strip_v(local);

    let r_parts: Vec<&str> = r_ver.split('.').collect();
    let l_parts: Vec<&str> = l_ver.split('.').collect();

    let max_len = std::cmp::max(r_parts.len(), l_parts.len());

    for i in 0..max_len {
        let r_num = r_parts
            .get(i)
            .and_then(|s| s.parse::<u32>().ok())
            .unwrap_or(0);
        let l_num = l_parts
            .get(i)
            .and_then(|s| s.parse::<u32>().ok())
            .unwrap_or(0);

        if r_num > l_num {
            return true;
        }
        if r_num < l_num {
            return false;
        }
    }
    false
}

fn is_update_available_from_tag(tag: &str, current: &str) -> bool {
    is_update_available(tag, current)
}

// ---------- channel payloads ----------

#[derive(Deserialize)]
struct CodebergRelease {
    tag_name: String,
    assets: Vec<CodebergAsset>,
}

#[derive(Deserialize)]
struct CodebergAsset {
    name: String,
    browser_download_url: String,
}

#[derive(Deserialize)]
struct GitlabRelease {
    tag_name: String,
    assets: GitlabAssets,
}

#[derive(Deserialize)]
struct GitlabAssets {
    #[serde(default)]
    links: Vec<GitlabLink>,
}

#[derive(Deserialize)]
struct GitlabLink {
    #[serde(default)]
    name: Option<String>,
    #[serde(default)]
    url: Option<String>,
    #[serde(default, rename = "direct_asset_url")]
    direct_asset_url: Option<String>,
}

/// Resolve the release tag and the installer download URL from a channel payload.
fn pick_installer(channel: &Channel, body: &str) -> AppResult<(String, String)> {
    match channel.name {
        "Codeberg" => {
            let release: CodebergRelease = serde_json::from_str(body)
                .map_err(|e| AppError::State(format!("Codeberg: failed to parse release: {e}")))?;
            let asset = release
                .assets
                .iter()
                .find(|a| is_installer_name(&a.name))
                .ok_or_else(|| {
                    AppError::State(format!(
                        "Codeberg: no installer asset found (assets: {:?})",
                        release
                            .assets
                            .iter()
                            .map(|a| a.name.clone())
                            .collect::<Vec<_>>()
                    ))
                })?;
            Ok((asset.browser_download_url.clone(), release.tag_name.clone()))
        }
        "GitLab" => {
            let release: GitlabRelease = serde_json::from_str(body)
                .map_err(|e| AppError::State(format!("GitLab: failed to parse release: {e}")))?;
            let link = release
                .assets
                .links
                .iter()
                .find(|l| {
                    let name = l.name.as_deref().unwrap_or_default();
                    is_installer_name(name)
                })
                .or_else(|| {
                    release.assets.links.iter().find(|l| {
                        l.direct_asset_url
                            .as_deref()
                            .or(l.url.as_deref())
                            .is_some_and(is_installer_url)
                    })
                })
                .ok_or_else(|| {
                    AppError::State(format!(
                        "GitLab: no installer asset found (links: {:?})",
                        release
                            .assets
                            .links
                            .iter()
                            .map(|l| {
                                l.name
                                    .clone()
                                    .or_else(|| l.direct_asset_url.clone())
                                    .or_else(|| l.url.clone())
                            })
                            .collect::<Vec<_>>()
                    ))
                })?;
            let url = link
                .direct_asset_url
                .clone()
                .or_else(|| link.url.clone())
                .ok_or_else(|| AppError::State("GitLab: asset link has no URL".to_string()))?;
            Ok((url, release.tag_name.clone()))
        }
        _ => Err(AppError::State("Unknown update channel".to_string())),
    }
}

fn is_installer_url(url: &str) -> bool {
    let lower = url.to_ascii_lowercase();
    lower.contains("nevzery") && lower.ends_with("setup.exe")
}

// ---------- HTTP ----------

async fn get_json(client: &reqwest::Client, url: &str) -> AppResult<String> {
    let resp = client
        .get(url)
        .header(reqwest::header::USER_AGENT, "BlurAutoClicker-by-nevzery")
        .timeout(std::time::Duration::from_secs(20))
        .send()
        .await
        .map_err(|e| AppError::State(format!("network error: {e}")))?;

    if !resp.status().is_success() {
        return Err(AppError::State(format!("HTTP {}", resp.status())));
    }

    resp.text()
        .await
        .map_err(|e| AppError::State(format!("failed to read response: {e}")))
}

async fn check_channel(
    client: &reqwest::Client,
    channel: &Channel,
    current_version: &str,
) -> AppResult<CheckUpdateResult> {
    let body = get_json(client, channel.api_url).await?;
    let (_url, tag) = pick_installer(channel, &body)?;

    Ok(CheckUpdateResult {
        current_version: current_version.to_string(),
        latest_version: strip_v(&tag).to_string(),
        update_available: is_update_available_from_tag(&tag, current_version),
        channel: channel.name.to_string(),
    })
}

#[tauri::command]
pub async fn check_for_updates(app: AppHandle) -> AppResult<CheckUpdateResult> {
    let current_version = app.package_info().version.to_string();
    let client = http_client();

    for channel in CHANNELS.iter() {
        match check_channel(&client, channel, &current_version).await {
            Ok(result) if result.update_available => {
                log::info!("[Updates] Update found via {}", channel.name);
                return Ok(result);
            }
            Ok(result) => {
                log::info!("[Updates] No update via {}", channel.name);
                let _ = result;
            }
            Err(e) => {
                log::warn!("[Updates] {} check failed: {e}", channel.name);
            }
        }
    }

    Ok(CheckUpdateResult {
        current_version,
        latest_version: String::new(),
        update_available: false,
        channel: String::new(),
    })
}

// ---------- download & install ----------

fn installer_target_path(tag: &str) -> AppResult<std::path::PathBuf> {
    let dir = std::env::temp_dir().join("BlurAutoClicker-update");
    std::fs::create_dir_all(&dir).map_err(AppError::Io)?;
    let file_name = format!("BlurAutoClicker_by_nevzery_{}_x64-setup.exe", strip_v(tag));
    Ok(dir.join(file_name))
}

async fn download_asset(
    client: &reqwest::Client,
    url: &str,
    channel: &Channel,
    path: &std::path::Path,
) -> AppResult<()> {
    log::info!("[Updates] Downloading {} from {}...", url, channel.name);
    let resp = client
        .get(url)
        .header(reqwest::header::USER_AGENT, "BlurAutoClicker-by-nevzery")
        .timeout(DOWNLOAD_TIMEOUT)
        .send()
        .await
        .map_err(|e| AppError::State(format!("{}: download failed: {e}", channel.name)))?;

    if !resp.status().is_success() {
        return Err(AppError::State(format!(
            "{}: download HTTP {}",
            channel.name,
            resp.status()
        )));
    }

    let bytes = resp
        .bytes()
        .await
        .map_err(|e| AppError::State(format!("{}: download failed: {e}", channel.name)))?;

    if bytes.len() < 1_000_000 {
        return Err(AppError::State(format!(
            "{}: downloaded file is unexpectedly small ({} bytes), aborting",
            channel.name,
            bytes.len()
        )));
    }

    std::fs::write(path, &bytes)
        .map_err(|e| AppError::State(format!("{}: failed to save installer: {e}", channel.name)))
}

fn find_existing_installer() -> Option<std::path::PathBuf> {
    let mut dirs = vec![std::env::temp_dir().join("BlurAutoClicker-update")];
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            dirs.push(dir.to_path_buf());
        }
    }

    let mut found: Option<(std::time::SystemTime, std::path::PathBuf)> = None;
    for dir in dirs {
        let Ok(entries) = std::fs::read_dir(&dir) else {
            continue;
        };
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|e| e.to_str()) != Some("exe") {
                continue;
            }
            let name = path
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or_default();
            if !is_installer_name(name) {
                continue;
            }
            let mtime = entry.metadata().ok().and_then(|m| m.modified().ok());
            let replace = match (&found, mtime) {
                (None, _) => true,
                (Some((best_time, _)), Some(mtime)) => mtime > *best_time,
                _ => false,
            };
            if replace {
                found = Some((mtime.unwrap_or(std::time::UNIX_EPOCH), path));
            }
        }
    }

    found.map(|(_, path)| path)
}

fn launch_silent_install(path: &std::path::Path) -> AppResult<()> {
    std::process::Command::new(path)
        .arg("/S")
        .spawn()
        .map_err(AppError::Io)?;
    Ok(())
}

fn try_launch_installer(app: &AppHandle, path: &std::path::Path) -> bool {
    match launch_silent_install(path) {
        Ok(()) => {
            log::info!("[Updates] Installer launched: {:?}", path);
            app.exit(0);
            true
        }
        Err(e) => {
            log::error!("[Updates] Failed to launch installer {:?}: {e}", path);
            let _ = std::fs::remove_file(path);
            false
        }
    }
}

#[tauri::command]
pub async fn download_and_install_update(app: AppHandle) -> AppResult<()> {
    let current_version = app.package_info().version.to_string();
    let client = http_client();

    let mut last_err: Option<AppError> = None;

    for channel in CHANNELS.iter() {
        log::info!("[Updates] Trying download via {}", channel.name);
        match async {
            let body = get_json(&client, channel.api_url).await?;
            let (url, tag) = pick_installer(channel, &body)?;

            if !is_update_available_from_tag(&tag, &current_version) {
                return Err(AppError::State(format!(
                    "{}: no newer version (remote {tag})",
                    channel.name
                )));
            }

            let path = installer_target_path(&tag)?;
            download_asset(&client, &url, channel, &path).await?;
            Ok::<_, AppError>(path)
        }
        .await
        {
            Ok(path) => {
                if try_launch_installer(&app, &path) {
                    return Ok(());
                }
                last_err = Some(AppError::State(format!(
                    "{}: failed to launch installer",
                    channel.name
                )));
            }
            Err(e) => {
                log::warn!("[Updates] {} download failed: {e}", channel.name);
                last_err = Some(e);
            }
        }
    }

    if let Some(path) = find_existing_installer() {
        log::info!(
            "[Updates] Using previously downloaded installer: {:?}",
            path
        );
        if try_launch_installer(&app, &path) {
            return Ok(());
        }
    }

    Err(last_err.unwrap_or_else(|| {
        AppError::State("no update available or all channels failed".to_string())
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn update_detection_ignores_v_prefix() {
        assert!(is_update_available("v1.0.0", "0.9.0"));
        assert!(!is_update_available("v0.2.0", "0.2.0"));
        assert!(!is_update_available("v0.1.9", "0.2.0"));
    }

    #[test]
    fn update_detection_handles_variable_length() {
        assert!(is_update_available("0.2.1", "0.2.0"));
        assert!(is_update_available("0.10.0", "0.9.9"));
        assert!(is_update_available("0.2.0.1", "0.2.0"));
    }

    #[test]
    fn installer_name_matching() {
        assert!(is_installer_name(
            "BlurAutoClicker_by_nevzery_0.2.1_x64-setup.exe"
        ));
        assert!(is_installer_name(
            "blurautoclicker_by_nevzery_0.2.1_x64-setup.exe"
        ));
        assert!(!is_installer_name("BlurAutoClicker_3.9.1_x64-setup.exe"));
        assert!(!is_installer_name("random-file.exe"));
    }

    #[test]
    fn codeberg_release_parsing() {
        let body = r#"{
            "tag_name": "v0.3.0",
            "assets": [
                {"name": "BlurAutoClicker_by_nevzery_0.3.0_x64-setup.exe", "browser_download_url": "https://codeberg.org/attachments/abc"}
            ]
        }"#;
        let channel = Channel {
            name: "Codeberg",
            api_url: "",
        };
        let (url, tag) = pick_installer(&channel, body).unwrap();
        assert_eq!(url, "https://codeberg.org/attachments/abc");
        assert_eq!(tag, "v0.3.0");
    }

    #[test]
    fn gitlab_release_parsing() {
        let body = r#"{
            "tag_name": "v0.3.0",
            "assets": {
                "links": [
                    {
                        "name": "BlurAutoClicker_by_nevzery_0.3.0_x64-setup.exe",
                        "url": "https://gitlab.com/dl",
                        "direct_asset_url": "https://gitlab.com/direct"
                    }
                ]
            }
        }"#;
        let channel = Channel {
            name: "GitLab",
            api_url: "",
        };
        let (url, tag) = pick_installer(&channel, body).unwrap();
        assert_eq!(url, "https://gitlab.com/direct");
        assert_eq!(tag, "v0.3.0");
    }

    #[test]
    fn gitlab_release_parsing_falls_back_to_url() {
        let body = r#"{
            "tag_name": "v0.3.0",
            "assets": {
                "links": [
                    {
                        "name": "setup.exe",
                        "url": "https://gitlab.com/download/BlurAutoClicker_by_nevzery_0.3.0_x64-setup.exe"
                    }
                ]
            }
        }"#;
        let channel = Channel {
            name: "GitLab",
            api_url: "",
        };
        let (url, tag) = pick_installer(&channel, body).unwrap();
        assert_eq!(
            url,
            "https://gitlab.com/download/BlurAutoClicker_by_nevzery_0.3.0_x64-setup.exe"
        );
        assert_eq!(tag, "v0.3.0");
    }

    #[test]
    fn missing_installer_is_an_error() {
        let body = r#"{"tag_name":"v0.3.0","assets":[]}"#;
        let channel = Channel {
            name: "Codeberg",
            api_url: "",
        };
        assert!(pick_installer(&channel, body).is_err());
    }
}
