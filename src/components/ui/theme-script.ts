export const THEME_KEY = "mdp_theme";
/**
 * Inline script for <head>: applies the saved theme before first paint (no flash).
 * "system" leaves data-theme unset so prefers-color-scheme decides.
 */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${THEME_KEY}");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}`;
