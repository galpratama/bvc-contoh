import { redirect } from "next/navigation";

// Proxy mengarahkan ke /login kalau belum masuk.
export default function Home() {
  redirect("/tasks");
}
