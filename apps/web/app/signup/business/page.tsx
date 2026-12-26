import { redirect } from "next/navigation";

export default function BusinessSignupPage() {
  redirect("/signup?type=BUSINESS_OPERATOR");
}
