import { AdminProviders } from "@/components/admin/admin-providers";
import SetupPage from "@/features/setup/SetupPage";

export default function Page() {
  return (
    <AdminProviders>
      <SetupPage />
    </AdminProviders>
  );
}
