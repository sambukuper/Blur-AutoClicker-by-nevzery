import {
  useCallback,
  useEffect,
  useState,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { openUrl } from "@tauri-apps/plugin-opener";
import type { AppInfo } from "../../../../store";
import { changelogEntries } from "../../../../changelog";
import ChangelogContent from "../../../ChangelogContent";
import UsageCard from "./UsageStats";
import type { StatsOverview } from "./usageSeries";
import { SettingsCard } from "./shared";

interface Props {
  appInfo: AppInfo;
  updateCheckStatus:
    "idle" | "checking" | "available" | "unavailable" | "error";
  onCheckForUpdate: () => void;
  onInstallUpdate?: () => void;
  updateInfo?: { latestVersion: string; channel: string } | null;
}

const UPDATE_BUTTON_LABELS = {
  idle: "Check for Update",
  checking: "Checking...",
  available: "Update found!",
  unavailable: "No update found",
  error: "Check failed",
} as const;

const CODEBERG_URL = "https://codeberg.org/nevzery/Blur-AutoClicker-by-nevzery";
const YOUTUBE_URL = "https://www.youtube.com/@nevzery";
const GITLAB_URL = "https://gitlab.com/n3vzery/Blur-AutoClicker-by-nevzery";
const GITHUB_URL = "https://github.com/illumcode";

export default function GeneralSection({
  appInfo,
  updateCheckStatus,
  onCheckForUpdate,
  onInstallUpdate,
  updateInfo,
}: Props) {
  const [overview, setOverview] = useState<StatsOverview | null>(null);
  const [showChangelog, setShowChangelog] = useState(false);

  useEffect(() => {
    const load = () => {
      invoke<StatsOverview>("get_stats_overview")
        .then(setOverview)
        .catch(() => {});
    };

    load();

    let cleanup: (() => void) | undefined;
    listen("stats-updated", load)
      .then((unlisten) => {
        cleanup = unlisten;
      })
      .catch(() => {});

    return () => {
      cleanup?.();
    };
  }, []);

  const updateButtonLabel = UPDATE_BUTTON_LABELS[updateCheckStatus];

  const updateStatusText =
    updateCheckStatus === "available" && updateInfo
      ? `v${updateInfo.latestVersion} available via ${updateInfo.channel}`
      : updateCheckStatus === "unavailable"
        ? "You're up to date"
        : "";

  const toggleChangelog = useCallback(() => setShowChangelog((v) => !v), []);

  const openCodeberg = useCallback((e: ReactMouseEvent) => {
    e.preventDefault();
    void openUrl(CODEBERG_URL);
  }, []);
  const openYoutube = useCallback((e: ReactMouseEvent) => {
    e.preventDefault();
    void openUrl(YOUTUBE_URL);
  }, []);
  const openGitlab = useCallback((e: ReactMouseEvent) => {
    e.preventDefault();
    void openUrl(GITLAB_URL);
  }, []);
  const openGithub = useCallback((e: ReactMouseEvent) => {
    e.preventDefault();
    void openUrl(GITHUB_URL);
  }, []);

  return (
    <>
      <SettingsCard>
        <div className="social-links">
          <span className="settings-label">Social</span>
          <div className="social-icons">
            <a
              className="social-icon social-icon--codeberg"
              href="#"
              title="Codeberg"
              onClick={openCodeberg}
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
              className="social-icon social-icon--youtube"
              href="#"
              title="YouTube"
              onClick={openYoutube}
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
            <a
              className="social-icon social-icon--gitlab"
              href="#"
              title="GitLab"
              onClick={openGitlab}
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
              onClick={openGithub}
            >
              <svg
                viewBox="0 0 24 24"
                fill="currentColor"
                width="18"
                height="18"
              >
                <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
              </svg>
            </a>
          </div>
        </div>
        <div className="settings-row settings-row--inline settings-row--reveal">
          <div className="settings-label-group settings-label-group--inline">
            <span className="settings-label">Version</span>
            <span className="settings-value">
              v{appInfo.version}
              {appInfo.portable ? " portable (no auto update)" : ""}
              {updateStatusText ? ` - ${updateStatusText}` : ""}
            </span>
          </div>
          <div className="settings-row-actions">
            <button
              className="settings-btn-secondary changelog-toggle-btn"
              onClick={toggleChangelog}
              aria-expanded={showChangelog}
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
            {updateCheckStatus === "available" && updateInfo ? (
              <button
                className="settings-btn-secondary check-update-btn"
                onClick={onInstallUpdate}
              >
                Download &amp; Install v{updateInfo.latestVersion}
              </button>
            ) : (
              <button
                className="settings-btn-secondary check-update-btn"
                onClick={onCheckForUpdate}
                disabled={updateCheckStatus !== "idle"}
              >
                {updateButtonLabel}
              </button>
            )}
          </div>
        </div>
        <div
          className={`changelog-reveal${showChangelog ? " changelog-reveal--open" : ""}`}
        >
          <div className="changelog-reveal-inner">
            <ChangelogContent entries={changelogEntries} />
          </div>
        </div>
      </SettingsCard>

      <UsageCard overview={overview} />
    </>
  );
}
