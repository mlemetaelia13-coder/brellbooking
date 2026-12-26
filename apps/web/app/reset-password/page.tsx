import { AuthFrame } from "../../components/auth/auth-frame";
import { ResetPasswordForm } from "../../components/auth/reset-password-form";

export default function ResetPasswordPage() {
  return (
    <AuthFrame eyebrow="Account recovery" title="Reset your password" subtitle="Use the 6-digit recovery code sent to your email.">
      <ResetPasswordForm />
    </AuthFrame>
  );
}
