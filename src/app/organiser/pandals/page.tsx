import { redirect } from "next/navigation";

/** The organiser home already carries the pandal list, QR codes and status. */
export default function OrganiserPandalsPage() {
  redirect("/organiser");
}
