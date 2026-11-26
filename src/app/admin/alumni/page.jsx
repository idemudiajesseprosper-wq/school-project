import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getAuthUser } from "../../../lib/authUser";
import AlumniDashboard from "./AlumniDashboard";

export const dynamic = "force-dynamic";

export default async function AdminAlumniPage() {
  const cookieStore = await cookies();
  const auth = await getAuthUser({ cookies: cookieStore }, ["admin"]);

  if (auth.error) redirect("/admin/login");

  return <AlumniDashboard />;
}
