import LeftSideBar from "./LeftSideBar";
import PlayGround from "./PlayGround";
import RightSideBar from "./RightSideBar";
import { InviteProvider } from "./state/InviteProvider";

export default function App() {
  return (
    <InviteProvider>
      <div className="flex h-screen overflow-hidden">
        <LeftSideBar />
        <PlayGround />
        <RightSideBar />
      </div>
    </InviteProvider>
  );
}
