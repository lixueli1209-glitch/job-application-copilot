import React from "react";
import { createRoot } from "react-dom/client";
import { JDWorkspace } from "./workspace";
import { ResumeEditor } from "./resume-editor";
import { ProfilePage } from "./profile";
import { ExperienceBank } from "./experience-bank";
import { ResumeLibrary } from "./resume-library";
import { ApplicationReadyProfile } from "./application-ready";
import { JobLibrary } from "./job-library";
import "./styles.css";
import "./panes.css";
import "./interactions.css";
import "./resume-editor.css";
import "./resume-editor-completion.css";
import "./reference-theme.css";
import "./calm-theme.css";
import "./profile.css";
import "./fixed-navigation.css";
import "./libraries.css";
import "./library-overrides.css";
import "./application-ready.css";
import "./application-ready-legibility.css";
import "./readability.css";
import "./resume-import.css";
import "./resume-priority.css";
import "./job-library.css";
import "./module-persistence.css";

const Page = location.pathname.startsWith("/profile")
  ? ProfilePage
  : location.pathname.startsWith("/experience-bank")
    ? ExperienceBank
    : location.pathname.startsWith("/application-ready")
      ? ApplicationReadyProfile
      : location.pathname === "/resumes" || location.pathname === "/resumes/"
        ? ResumeLibrary
        : location.pathname.includes("/resumes/")
          ? ResumeEditor
          : location.pathname === "/jobs" || location.pathname === "/jobs/"
            ? JobLibrary
            : JDWorkspace;
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Page />
  </React.StrictMode>,
);
