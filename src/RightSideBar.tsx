import OutputPanel from "./components/OutputPanel";
import RecipientsPanel from "./components/RecipientsPanel";
import TextControls from "./components/TextControls";

export default function RightSideBar() {
  return (
    <aside className="w-80 shrink-0 bg-gray-100 p-4 shadow-lg h-screen overflow-y-auto flex flex-col gap-6">
      <TextControls />
      <RecipientsPanel />
      <OutputPanel />
    </aside>
  );
}
