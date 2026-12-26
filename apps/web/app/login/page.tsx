import { AuthFrame } from "../../components/auth/auth-frame";
import { LoginForm } from "../../components/auth/login-form";

export default function LoginPage() {
  return (
    <AuthFrame eyebrow="Welcome back" title="Welcome back to BrellBook" subtitle="Access your travel, bookings and workspace.">
      <LoginForm />
    </AuthFrame>
  );
}
