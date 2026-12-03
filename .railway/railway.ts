import { defineRailway, github, project, service } from "railway/iac";

export default defineRailway(() => {
  const web = service("repro", {
    source: github("WillRaphaelson/railway-clickable-repro", { branch: "main" }),
    start: "npm start",
    env: { REPRO_MODE: "railway" },
    deploy: { healthcheckPath: "/health" },
  });
  return project("clickable-bug-reports", { resources: [web] });
});
