// The signed-in member's home city, in the shape the city selector uses.
import { db } from "@/lib/db";
import { viewer } from "@/lib/security";

const select = { slug: true, name: true, countryCode: true, lat: true, lng: true, timezone: true } as const;

export async function homeCityOf(userId: string) {
  return (await db.userProfile.findUnique({ where: { userId }, select: { homeCity: { select } } }))?.homeCity ?? null;
}

export async function viewerHomeCity() {
  const user = await viewer();
  return user ? homeCityOf(user.id) : null;
}
