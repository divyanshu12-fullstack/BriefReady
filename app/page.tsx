import { BriefEditor } from "./brief-editor";

export const dynamic = "force-dynamic";

export default function Home() {
  return <BriefEditor aiAvailable={Boolean(process.env.OPENAI_API_KEY?.trim())} />;
}
