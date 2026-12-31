import { useAction } from "../lib/action.js";
import { useApp } from "../lib/app.jsx";
import { Avatar, Button, ErrorNote, PageHeader } from "../ui/index.js";
import { api } from "./api.js";
import { here, inviter, kindOf, SHARED } from "./bonds.js";

// 收到邀请：先说清答应以后会怎样，两个回答一样好点。
export function Invitation({ bond }) {
  const { navigate } = useApp();
  const { busy, error, run } = useAction();
  const from = inviter(bond);
  const others = here(bond.people).filter((p) => p.user.id !== from?.id);
  const answer = (accept) =>
    run(accept ? "yes" : "no", () => api.answer(bond.id, accept), () => !accept && navigate("/connections"));
  return (
    <div className="bonds-invitation">
      {from && <Avatar user={from} size={64} />}
      <PageHeader
        title={`${from?.display_name ?? "有人"} ${bond.kind === "family" && bond.name ? `邀请你成为「${bond.name}」的一家人` : kindOf(bond.kind).asks}`}
        lead={others.length ? `已经在里面的还有 ${others.map((p) => p.user.display_name).join("、")}。` : undefined}
      />
      <div className="bonds-terms">
        <h2>答应以后</h2>
        <p>{SHARED}</p>
        <p>以后想分开，随时都可以，不需要说明理由。</p>
      </div>
      <div className="bonds-answers">
        <Button busy={busy === "no"} onClick={() => answer(false)}>
          先不了
        </Button>
        <Button busy={busy === "yes"} onClick={() => answer(true)}>
          答应
        </Button>
      </div>
      {error && <ErrorNote error={error} />}
    </div>
  );
}
