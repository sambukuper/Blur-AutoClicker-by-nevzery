import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import type { AppInfo } from "../../../../store";
import { changelogEntries } from "../../../../changelog";
import ChangelogContent from "../../../ChangelogContent";
import { SettingsCard } from "./shared";

interface CumulativeStats {
  totalClicks: number;
  totalTimeSecs: number;
  totalSessions: number;
  avgCpu: number;
}

function formatTime(totalSeconds: number, language: string): string {
  if (totalSeconds < 0.01) return "0s";
  if (totalSeconds < 60) {
    return `${Math.floor(totalSeconds).toLocaleString(language)}s`;
  }
  if (totalSeconds < 3600) {
    const m = Math.floor(totalSeconds / 60);
    const s = Math.floor(totalSeconds % 60);
    return s > 0
      ? `${m.toLocaleString(language)}m ${s.toLocaleString(language)}s`
      : `${m.toLocaleString(language)}m`;
  }
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  return m > 0
    ? `${h.toLocaleString(language)}h ${m.toLocaleString(language)}m`
    : `${h.toLocaleString(language)}h`;
}

function formatNumber(n: number, language: string): string {
  return Math.floor(n).toLocaleString(language);
}

function formatCpu(
  cpu: number,
  language: string,
  notAvailable: string,
): string {
  if (cpu < 0) return notAvailable;
  return `${cpu.toLocaleString(language, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`;
}

interface Props {
  appInfo: AppInfo;
  updateCheckStatus?: "idle" | "checking" | "available" | "unavailable" | "error";
  onCheckForUpdate?: () => void;
  onInstallUpdate?: () => void;
  updateInfo?: { latestVersion: string; channel: string } | null;
}

export default function GeneralSection({
  appInfo,
  updateCheckStatus = "idle",
  onCheckForUpdate,
  onInstallUpdate,
  updateInfo,
}: Props) {
  const [stats, setStats] = useState<CumulativeStats | null>(null);
  const [showChangelog, setShowChangelog] = useState(false);
  const language = "en";

  useEffect(() => {
    invoke<CumulativeStats>("get_stats")
      .then(setStats)
      .catch(() => {});
  }, []);

  const hasStats = stats !== null && stats.totalSessions > 0;

  const updateButtonLabel = {
    idle: "Check for Update",
    checking: "Checking...",
    available: "Update found!",
    unavailable: "No update found",
    error: "Check failed",
  }[updateCheckStatus];

  const updateStatusText = (() => {
    switch (updateCheckStatus) {
      case "checking":
        return "Checking...";
      case "available":
        return updateInfo
          ? `v${updateInfo.latestVersion} available via ${updateInfo.channel}`
          : "Update available";
      case "unavailable":
        return "You're up to date";
      case "error":
        return "Check failed";
      default:
        return "";
    }
  })();

  return (
    <>
      <SettingsCard title="About" description="Version and changelog.">
        <div className="social-links">
          <span className="settings-label">Social</span>
          <div className="social-icons">
            <a
              className="social-icon social-icon--codeberg"
              href="#"
              title="Codeberg"
              onClick={(e) => {
                e.preventDefault();
                void openUrl("https://codeberg.org/nevzery");
              }}
            >
              <svg
                viewBox="0 0 24 24"
                fill="currentColor"
                width="18"
                height="18"
              >
                <path d="M11.955.49A12 12 0 0 0 0 12.49a12 12 0 0 0 12.045 12 12 12 0 0 0 11.955-12A12 12 0 0 0 12 .49zm.366 4.23c.338.021.676.066 1.006.132a6.136 6.136 0 0 1 3.84 2.22 6.177 6.177 0 0 1 1.302 4.13 6.133 6.133 0 0 1-1.433 3.739 6.117 6.117 0 0 1-3.277 2.003c-.71.188-1.447.232-2.172.13-.152 0-.152-.243 0-.282 1.64-.361 2.902-1.343 3.601-2.742.537-1.075.668-2.307.366-3.47a4.848 4.848 0 0 0-2.2-2.837c-1.53-.88-3.422-.62-4.68.642-.7.705-1.107 1.665-1.16 2.677.026.887.277 1.751.732 2.49.42.816 1.092 1.474 1.903 1.852.245.119.12.4 0 .466l-.087.045c-.145.04-.282-.132-.371-.228a6.702 6.702 0 0 1-1.932-3.983 6.814 6.814 0 0 1 .65-3.923 6.668 6.668 0 0 1 2.92-2.946c.87-.443 1.827-.676 2.782-.681zm2.63 8.972c.184.238.33.5.434.78.158.423.227.876.203 1.326.012.741-.182 1.477-.563 2.117-.798 1.379-2.25 2.218-3.846 2.27-1.025.037-2.043-.208-2.934-.709l-.093-.054c-.152-.11-.08-.31 0-.436.237-.391.581-.729.86-1.09.129-.167.19-.382.142-.586a.69.69 0 0 0-.163-.303c-.634-.832-1.035-1.81-1.166-2.836a6.1 6.1 0 0 1 .23-2.055c.063-.231.411-.211.424.018.078 1.22.74 2.233 1.8 2.763.602.316 1.27.478 1.944.478.262-.018.524-.064.777-.137a1.62 1.62 0 0 0 1.061-1.098c.046-.147.024-.302-.06-.43a1.56 1.56 0 0 0-.952-.652.73.73 0 0 1 .361-.977c.342-.116.708-.13 1.058-.038.403.077.78.265 1.085.547z" />
              </svg>
            </a>
            <a
              className="social-icon social-icon--gitlab"
              href="#"
              title="GitLab"
              onClick={(e) => {
                e.preventDefault();
                void openUrl("https://gitlab.com/n3vzery");
              }}
            >
              <svg
                viewBox="0 0 24 24"
                fill="currentColor"
                width="18"
                height="18"
              >
                <path d="M22.65 14.39 12 22.13 1.35 14.39a.84.84 0 0 1-.3-.94l1.22-3.78 2.44-7.51A.42.42 0 0 1 4.82 2a.43.43 0 0 1 .58 0 .42.42 0 0 1 .11.18l2.44 7.49h8.1l2.44-7.51A.42.42 0 0 1 18.6 2a.43.43 0 0 1 .58 0 .42.42 0 0 1 .11.18l2.44 7.51L23 13.45a.84.84 0 0 1-.35.94Z" />
              </svg>
            </a>
            <a
              className="social-icon social-icon--github"
              href="#"
              title="GitHub"
              onClick={(e) => {
                e.preventDefault();
                void openUrl("https://github.com/illumcode");
              }}
            >
              <svg
                viewBox="0 0 24 24"
                fill="currentColor"
                width="18"
                height="18"
              >
                <path d="M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.2.8-.6v-2c-3.3.7-4-1.4-4-1.4-.5-1.3-1.2-1.7-1.2-1.7-1-.7.1-.7.1-.7 1.1.1 1.7 1.2 1.7 1.2 1 .1.8 1.8 3.4 1.2.1-.7.4-1.2.7-1.5-2.7-.3-5.4-1.3-5.4-6a4.7 4.7 0 0 1 1.2-3.2c-.1-.3-.5-1.5.1-3.2 0 0 1-.3 3.3 1.2a11.2 11.2 0 0 1 6.1 0c2.3-1.5 3.3-1.2 3.3-1.2.6 1.7.2 2.9.1 3.2a4.7 4.7 0 0 1 1.2 3.2c0 4.7-2.8 5.7-5.4 6 .4.3.8 1 .8 2.1v3.1c0 .4.2.7.8.6A12 12 0 0 0 12 .3" />
              </svg>
            </a>
            <a
              className="social-icon social-icon--youtube"
              href="#"
              title="YouTube"
              onClick={(e) => {
                e.preventDefault();
                void openUrl("https://www.youtube.com/@nevzery");
              }}
            >
              <svg
                viewBox="0 0 24 24"
                fill="currentColor"
                width="18"
                height="18"
              >
                <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
              </svg>
            </a>
          </div>
        </div>
        <div className="settings-row">
          <div className="settings-label-group settings-label-group--inline">
            <span className="settings-label">Version</span>
            <span className="settings-value">v{appInfo.version}</span>
          </div>
          <div className="settings-row-actions">
            <button
              className="settings-btn-secondary changelog-toggle-btn"
              onClick={() => setShowChangelog((v) => !v)}
            >
              <svg
                className={`changelog-arrow${showChangelog ? " open" : ""}`}
                width="10"
                height="10"
                viewBox="0 0 10 10"
                fill="none"
              >
                <path
                  d="M3 1L7 5L3 9"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              {showChangelog ? "Hide Changes" : "Show Changes"}
            </button>
          </div>
        </div>
        {showChangelog && <ChangelogContent entries={changelogEntries} />}
        <div className="settings-row">
          <div className="settings-label-group settings-label-group--inline">
            <span className="settings-label">Updates</span>
            <span className="settings-value">{updateStatusText}</span>
          </div>
          <div className="settings-row-actions">
            {updateCheckStatus === "available" && updateInfo ? (
              <button
                className="settings-btn-secondary check-update-btn"
                onClick={onInstallUpdate}
              >
                Download & Install v{updateInfo.latestVersion}
              </button>
            ) : (
              <button
                className="settings-btn-secondary check-update-btn"
                onClick={onCheckForUpdate}
                disabled={updateCheckStatus === "checking"}
              >
                {updateButtonLabel}
              </button>
            )}
          </div>
        </div>
      </SettingsCard>

      <SettingsCard
        title="Usage"
        description="Clicking statistics for all sessions (only stored locally)."
      >
        {hasStats ? (
          <div className="stats-grid">
            <div className="stats-cell">
              <span className="stats-cell-label">Total Clicks</span>
              <span className="stats-cell-value">
                {formatNumber(stats.totalClicks, language)}
              </span>
            </div>
            <div className="stats-cell">
              <span className="stats-cell-label">Total Clicking Time</span>
              <span className="stats-cell-value">
                {formatTime(stats.totalTimeSecs, language)}
              </span>
            </div>
            <div className="stats-cell">
              <span className="stats-cell-label">Average CPU Usage</span>
              <span className="stats-cell-value">
                {formatCpu(stats.avgCpu, language, "N/A")}
              </span>
            </div>
            <div className="stats-cell">
              <span className="stats-cell-label">Clicking Sessions</span>
              <span className="stats-cell-value">
                {formatNumber(stats.totalSessions, language)}
              </span>
            </div>
          </div>
        ) : (
          <div className="stats-empty">No session data yet.</div>
        )}
      </SettingsCard>
    </>
  );
}
