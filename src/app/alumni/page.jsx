import AlumniPage from "./AlumniPage";
import Footer from "../components/Footer";

export const metadata = {
  title: "Alumni Stories",
  description: "Celebrate the journeys of Winners' Foundation School alumni and share your own story.",
  alternates: { canonical: "/alumni" },
};

export default function Page() {
  return <><AlumniPage /><Footer /></>;
}
