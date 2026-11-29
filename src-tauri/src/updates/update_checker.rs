use std::sync::OnceLock;
use std::time::Duration;

use reqwest::header::USER_AGENT;

use crate::error::AppError;
use crate::error::AppResult;

const MAX_RESPONSE_BYTES: u64 = 1_000_000;

static HTTP_CLIENT: OnceLock<reqwest::Client> = OnceLock::new();

fn http_client() -> &'static reqwest::Client {
    HTTP_CLIENT.get_or_init(|| {
        reqwest::Client::builder()
            .timeout(Duration::from_secs(10))
            .build()
            .expect("HTTP client builder with fixed 10s timeout should not fail")
    })
}

fn ensure_size(len: Option<u64>) -> Result<(), AppError> {
    if let Some(n) = len {
        if n > MAX_RESPONSE_BYTES {
            return Err(AppError::Network("Response too large".into()));
        }
    }
    Ok(())
}

#[tauri::command]
pub async fn fetch_changelog() -> AppResult<String> {
    let url = "https://raw.githubusercontent.com/Blur009/Blur-AutoClicker/main/CHANGELOG.md";
    let client = http_client();

    let response = client
        .get(url)
        .header(USER_AGENT, "BlurAutoClicker")
        .send()
        .await
        .map_err(|e| AppError::Network(format!("Network error: {}", e)))?
        .error_for_status()
        .map_err(|e| AppError::Network(format!("HTTP error: {}", e)))?;

    ensure_size(response.content_length())?;

    let bytes = response
        .bytes()
        .await
        .map_err(|e| AppError::Network(format!("Failed to read changelog: {}", e)))?;
    if bytes.len() as u64 > MAX_RESPONSE_BYTES {
        return Err(AppError::Network(format!(
            "Changelog too large (>{} bytes)",
            MAX_RESPONSE_BYTES
        )));
    }
    let text = std::str::from_utf8(&bytes)
        .map_err(|e| AppError::Network(format!("Changelog not valid UTF-8: {}", e)))?;

    Ok(text.trim().to_owned())
}
