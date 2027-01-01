import { BAR_AFTER_DETAILS, BAR_DISMISS_KEY, DETAIL_PATH, DETAIL_VIEWS_KEY, DISMISS_MS } from "@/lib/auth-gate/intent";
export const THEME_KEY = "mdp_theme";
/**
 * Inline script for <head>: applies the saved theme before first paint (no flash).
 * No saved choice means the night look (the product's default). "system" leaves data-theme unset so prefers-color-scheme decides. data-scheme always holds the colours in use
 * ("light" or "dark"), for style rules that need to match both an explicit choice and a dark device.
 * data-join-bar="off": the join bar was dismissed in the last 24 hours, or the visitor has not yet opened
 * BAR_AFTER_DETAILS detail pages this session (this one included), so the server-rendered bar stays hidden.
 */
export const THEME_SCRIPT = `(function(){var d=document.documentElement,m=matchMedia("(prefers-color-scheme: dark)");function s(){d.setAttribute("data-scheme",d.getAttribute("data-theme")||(m.matches?"dark":"light"))}try{var t=localStorage.getItem("${THEME_KEY}");if(t==="light"||t==="dark")d.setAttribute("data-theme",t);else if(t!=="system")d.setAttribute("data-theme","dark");var b=+localStorage.getItem("${BAR_DISMISS_KEY}");if(b>0&&Date.now()-b<${DISMISS_MS})d.setAttribute("data-join-bar","off")}catch(e){}try{d.setAttribute("data-join-bar","off");var v=JSON.parse(sessionStorage.getItem("${DETAIL_VIEWS_KEY}")||"[]"),p=location.pathname;if(!Array.isArray(v))v=[];if(/${DETAIL_PATH.source}/.test(p)&&v.indexOf(p)<0)v.push(p);if(v.length>=${BAR_AFTER_DETAILS}&&!(b>0&&Date.now()-b<${DISMISS_MS}))d.removeAttribute("data-join-bar")}catch(e){}s();m.addEventListener("change",s);addEventListener("mdp-theme-change",s)})()`;
