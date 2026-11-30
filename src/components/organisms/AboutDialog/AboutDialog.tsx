import { useEffect, useId, useState } from "react";
import { TauriApi } from "../../../api/tauri";
import { REPOSITORY_URL } from "../../../appInfo";
import { Button } from "../../atoms/Button/Button";
import { ErgoThemeLogo } from "../../atoms/ErgoThemeLogo/ErgoThemeLogo";
import { Dialog } from "../../molecules/Dialog/Dialog";
import { m } from "../../../paraglide/messages.js";
import styles from "./AboutDialog.module.css";

export interface AboutDialogProps {
    onClose: () => void;
}

export const AboutDialog = ({ onClose }: AboutDialogProps) => {
    const titleId = useId();
    const [version, setVersion] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        void TauriApi.getAppVersion()
            .then((value) => {
                if (!cancelled) {
                    setVersion(value);
                }
            })
            .catch(() => undefined);
        return () => {
            cancelled = true;
        };
    }, []);

    return (
        <Dialog
            size="sm"
            title={m.menubar_about()}
            titleId={titleId}
            cancelAction={{ label: m.about_close(), onClick: onClose }}
            onBackdropClick={onClose}
        >
            <div className={styles.about}>
                <ErgoThemeLogo
                    className={styles.logo}
                    alt={m.welcome_app_icon_label()}
                />
                <div className={styles.identity}>
                    <p className={styles.name}>{m.about_app_name()}</p>
                    <p className={styles.version}>
                        {version ? m.about_version({ version }) : "\u00a0"}
                    </p>
                </div>
                <p className={styles.tagline}>{m.welcome_tagline()}</p>
                <p className={styles.repository}>{REPOSITORY_URL}</p>
                <Button
                    size="small"
                    type="button"
                    variant="secondary"
                    onClick={() => {
                        void TauriApi.openExternalUrl(REPOSITORY_URL).catch(
                            () => undefined,
                        );
                    }}
                >
                    {m.about_open_repository()}
                </Button>
            </div>
        </Dialog>
    );
};
