import { AuthFrame } from "../../components/auth/auth-frame";
import { SignupForm } from "../../components/auth/signup-form";

export default function SignupPage() {
  return (
    <AuthFrame eyebrow="Get started" title="Create your workspace" subtitle="Join as a customer, business or travel agency.">
      <SignupForm />
    </AuthFrame>
  );
}
