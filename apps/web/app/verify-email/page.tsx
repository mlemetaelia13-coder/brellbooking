import { AuthFrame } from "../../components/auth/auth-frame";
import { VerifyEmailForm } from "../../components/auth/verify-email-form";

export default function VerifyEmailPage() {
  return (
    <AuthFrame eyebrow="Security challenge" title="Verify your email" subtitle="Enter the 6-digit code we sent to your inbox.">
      <VerifyEmailForm />
    </AuthFrame>
  );
}
