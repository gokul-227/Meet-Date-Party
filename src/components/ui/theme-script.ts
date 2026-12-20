import { BAR_DISMISS_KEY, DISMISS_MS } from "@/lib/auth-gate/intent";
export const THEME_KEY = "mdp_theme";
/**
 * Inline script for <head>: applies the saved theme before first paint (no flash).
 * "system" leaves data-theme unset so prefers-color-scheme decides. data-scheme always holds the colours in use
 * ("light" or "dark"), for style rules that need to match both an explicit choice and a dark device.
 * data-join-bar="off": the join bar was dismissed in the last 24 hours, so the server-rendered one stays hidden.
 */
export const THEME_SCRIPT = `(function(){var d=document.documentElement,m=matchMedia("(prefers-color-scheme: dark)");function s(){d.setAttribute("data-scheme",d.getAttribute("data-theme")||(m.matches?"dark":"light"))}try{var t=localStorage.getItem("${THEME_KEY}");if(t==="light"||t==="dark")d.setAttribute("data-theme",t);var b=+localStorage.getItem("${BAR_DISMISS_KEY}");if(b>0&&Date.now()-b<${DISMISS_MS})d.setAttribute("data-join-bar","off")}catch(e){}s();m.addEventListener("change",s);addEventListener("mdp-theme-change",s)})()`;
