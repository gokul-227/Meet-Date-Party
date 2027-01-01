"use client";
// Client entry points of the catch-all page ([[...slug]]/page.tsx), each in its own chunk. Imported statically,
// every page (events, cities, event detail) shipped the admin console, the creator app and the landing page too.
// next/dynamic keeps server rendering; the browser only downloads the entry the server actually rendered.
import dynamic from "next/dynamic";

export const Experience = dynamic(() => import("./experience"));
export const AuthScreen = dynamic(() => import("./account/auth-screen"));
export const Landing = dynamic(() => import("./landing"));
export const AdminConsole = dynamic(() => import("./admin/console"));
export const DiscoveryExperience = dynamic(() => import("./discovery/router"));
export const StaffLogin = dynamic(() => import("./admin/staff-login").then((m) => m.StaffLogin));
export const StaffVerify = dynamic(() => import("./admin/staff-verify").then((m) => m.StaffVerify));
export const Welcome = dynamic(() => import("./onboarding/welcome").then((m) => m.Welcome));
