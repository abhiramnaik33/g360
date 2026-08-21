import { redirect } from "next/navigation";

/** The console hands inspection work to the field surface, which owns it. */
export default async function NewInspectionRedirect(
  props: PageProps<"/inspections/new">,
) {
  const search = await props.searchParams;
  const pandal = typeof search.pandal === "string" ? search.pandal : "";
  redirect(pandal ? `/officer/inspections/new?pandal=${pandal}` : "/officer/nearby");
}
