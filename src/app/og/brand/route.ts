import { GET as renderCard } from "../[...path]/route";

export const dynamic = "force-static";

export function GET(request: Request) {
  return renderCard(request, { params: Promise.resolve({ path: ["site"] }) });
}
