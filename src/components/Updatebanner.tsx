import { invoke } from "@tauri-apps/api/core";
import { error } from "@tauri-apps/plugin-log";
import { useState } from "react";

import "./Updatebanner.css";

interface UpdateBannerProps {
  currentVersion: string;
  latestVersion: string;
  channel: string;
}

type UpdateStage = "ready" | "installing" | "error";

export default function UpdateBanner({
  currentVersion,
  latestVersion,
  channel,
}: UpdateBannerProps) {
  const [stage, setStage] = useState<UpdateStage>("ready");
  const [statusText, setStatusText] = useState<string | null>(null);

  const handleUpdate = async () => {
    try {
      setStage("installing");
      setStatusText("Downloading update...");
      await invoke("download_and_install_update");
      // If we reach here, the app did not exit (e.g. installer failed to launch).
      setStage("error");
      setStatusText("Update install failed.");
    } catch (err) {
      error(
        JSON.stringify({ source: "Updatebanner.install", error: String(err) }),
      );
      setStage("error");
      setStatusText("Update install failed.");
    }
  };

  const installDisabledReason =
    stage === "installing"
      ? "The update is already being downloaded. Wait for the current install to finish."
      : undefined;

  return (
    <div className="update-banner">
      <span className="update-banner-text">v{currentVersion}</span>
      <span className="update-banner-text">to</span>
      <span className="update-banner-text-new-version">
        v{latestVersion}
      </span>
      <span className="update-banner-channel">{channel}</span>
      {statusText && (
        <span className="update-banner-status" data-stage={stage}>
          {statusText}
        </span>
      )}
      {installDisabledReason ? (
        <span className="update-banner-status" data-stage={stage}>
          {statusText}
        </span>
      ) : (
        <button
          className="update-banner-btn"
          onClick={handleUpdate}
          disabled={stage === "installing"}
        >
          {stage === "installing" ? "Installing..." : "Download and Install"}
        </button>
      )}
    </div>
  );
}
