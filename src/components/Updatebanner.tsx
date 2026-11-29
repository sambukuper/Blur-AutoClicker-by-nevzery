import { invoke } from "@tauri-apps/api/core";
import { useState } from "react";

import { logDiagnostic } from "../diagnostics";
import "./Updatebanner.css";

// Custom update banner (fork by nevzery): the update itself is downloaded
// and installed by the backend 2-channel updater (Codeberg + GitLab) via
// the `download_and_install_update` command, not the Tauri updater plugin.
interface UpdateBannerProps {
  currentVersion: string;
  latestVersion: string;
  channel?: string;
  portable?: boolean;
  preview?: boolean;
}

type UpdateStage = "ready" | "installing" | "error";

export default function UpdateBanner({
  currentVersion,
  latestVersion,
  channel,
  preview = false,
}: UpdateBannerProps) {
  const [stage, setStage] = useState<UpdateStage>("ready");
  const [statusText, setStatusText] = useState<string | null>(null);

  const handleUpdate = async () => {
    if (preview) return;
    try {
      setStage("installing");
      setStatusText("Downloading update...");
      await invoke("download_and_install_update");
      // If we reach here, the app did not exit (e.g. installer failed to launch).
      setStage("error");
      setStatusText("Update install failed.");
    } catch (err) {
      logDiagnostic("Updatebanner.install", { error: String(err) });
      setStage("error");
      setStatusText("Update install failed.");
    }
  };

  return (
    <div className="update-banner">
      <span className="update-banner-text-old-version">v{currentVersion}</span>
      <span className="update-banner-text">to</span>
      <span className="update-banner-text-new-version">v{latestVersion}</span>
      {channel && <span className="update-banner-channel">{channel}</span>}
      {statusText && (
        <span className="update-banner-status" data-stage={stage}>
          {statusText}
        </span>
      )}
      <button
        className="update-banner-btn"
        onClick={handleUpdate}
        disabled={stage === "installing"}
      >
        {stage === "installing" ? "Installing..." : "Download and Install"}
      </button>
    </div>
  );
}
