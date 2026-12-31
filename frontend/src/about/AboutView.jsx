import { useState } from "react";
import { api } from "./api.js";
import { useApp } from "../lib/app.jsx";
import { forget } from "../lib/keep.js";
import { FORMS, useForm } from "../forms/index.js";
import { useMood } from "../lib/mood.js";
import { useFeatures } from "../lib/parts.jsx";
import { isGuest } from "../lib/person.js";
import { THEMES, useTheme } from "../themes/index.jsx";
import { Button, Choices, Confirm, List, Page, PageHeader, Row, SimTag } from "../ui/index.js";
import "./about.css";

export default function AboutView() {
  const { meta, me, boot, bump, toast, navigate } = useApp();
  const guest = isGuest(me);
  const features = useFeatures();
  const all = (field) => features.flatMap((feature) => feature[field] ?? []);
  const [asking, setAsking] = useState(false);
  const { theme, setTheme } = useTheme();
  const { form, setForm } = useForm();
  useMood({ dawn: 0.12, calm: 0.5 });

  async function reset() {
    try {
      await api.reset();
      forget(...all("keeps"));
      bump();
      toast("演示数据已恢复。");
    } catch (error) {
      toast(error.message, "error");
    }
    setAsking(false);
  }

  async function leave() {
    try {
      await api.leave();
      toast("已经离开，你的内容都删掉了。");
      navigate("/tree");
      boot.retry();
    } catch (error) {
      toast(error.message, "error");
      setAsking(false);
    }
  }

  return (
    <Page>
      <PageHeader back={{ href: "#/tree", label: "主页" }} title="说明" />
      <div className="app-promise">
        {all("promise").map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>

      <section className="app-about-section" aria-labelledby="about-what">
        <h2 id="about-what">这个原型是什么</h2>
        <p>记下做过的和想做的事，认识在意同一件事的人。</p>
      </section>

      <section className="app-about-section" aria-labelledby="about-look">
        <h2 id="about-look">换个样子</h2>
        <Choices
          label="颜色和动效"
          options={THEMES.map(({ id, name, swatch }) => ({ value: id, label: name, swatch }))}
          value={theme.id}
          onChange={setTheme}
        />
        <Choices
          label="做过的事长成什么"
          options={FORMS.map(({ id, name }) => ({ value: id, label: name }))}
          value={form.id}
          onChange={setForm}
        />
      </section>

      <section className="app-about-section" aria-labelledby="about-more">
        <h2 id="about-more">还有这些</h2>
        <List>
          {all("links").map(({ title, text, href }) => (
            <Row key={href} href={href} title={title} note={text} />
          ))}
        </List>
      </section>

      <section className="app-about-section" aria-labelledby="about-sim">
        <h2 id="about-sim">
          哪些是模拟的 <SimTag />
        </h2>
        <p>「身边的人」不是模拟的：他们就在现场，招呼、回应和信都由本人写。</p>
        <dl className="ui-list app-facts">
          {meta.simulated.map(({ key, label, detail }) => (
            <div key={key}>
              <dt>{label}</dt>
              <dd>{detail}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="app-about-section" aria-labelledby="about-privacy">
        <h2 id="about-privacy">隐私规则</h2>
        <dl className="ui-list app-facts">
          {all("privacy").map(([rule, detail]) => (
            <div key={rule}>
              <dt>{rule}</dt>
              <dd>{detail}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="app-about-section" aria-labelledby="about-need">
        <h2 id="about-need">它不能替代什么</h2>
        <p>
          系统给出的只是「可能的需求」，由你自己确认，不是心理诊断。如果你正处在危险或难以承受的痛苦中，请先联系身边可信任的人，或拨打当地的急救与心理援助电话。
        </p>
      </section>

      {guest ? (
        <section className="app-about-section" aria-labelledby="about-leave">
          <h2 id="about-leave">离开现场</h2>
          <p>你的名字、清单、照片和对话都会从这台电脑上删掉。</p>
          <Button variant="danger" onClick={() => setAsking(true)}>
            离开并删掉我的全部内容
          </Button>
        </section>
      ) : (
        <section className="app-about-section" aria-labelledby="about-reset">
          <h2 id="about-reset">重新开始演示</h2>
          <p>数据只存在这台电脑上。恢复后，清单、探索、连接和对话都会回到最初的虚构内容，现场加入的人也要重新加入。</p>
          <Button variant="danger" onClick={() => setAsking(true)}>
            恢复演示数据
          </Button>
        </section>
      )}

      <Confirm
        open={asking}
        title={guest ? "离开并删掉全部内容？" : "恢复演示数据？"}
        body={
          guest
            ? "和你连上的人也看不到你们的对话了。删掉以后找不回来。"
            : "你在演示中新增和修改的内容都会清除，无法撤销。"
        }
        confirmLabel={guest ? "离开并删掉" : "恢复"}
        danger
        onConfirm={guest ? leave : reset}
        onCancel={() => setAsking(false)}
      />
    </Page>
  );
}
