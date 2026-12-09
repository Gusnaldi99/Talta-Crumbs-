import { getAuthAndStore } from "@/actions/store";
import { SettingsClient } from "@/components/settings/SettingsClient";

export default async function PengaturanPage() {
  const { store } = await getAuthAndStore();
  return <SettingsClient store={store} />;
}
