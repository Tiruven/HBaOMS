// app/sign-up/[[...sign-up]]/page.tsx
import { AuthShell } from "@/components/shared/AuthShell";

export default function SignUpPage() {
  return <AuthShell mode="sign-up" />;
}
