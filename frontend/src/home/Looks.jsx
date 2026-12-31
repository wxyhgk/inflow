import { useState } from "react";
import { FORMS, useForm } from "../forms/index.js";
import { Preview } from "../forms/Preview.jsx";
import { Popover } from "../ui/index.js";

// 首页上换样子。第一次来自己打开（默认的形式不用问时不打开），挑过或关掉以后不再自己打开。itemsOf(form) 是那种样子要画的事。
export default function Looks({ itemsOf, seed }) {
  const { form, setForm, picked } = useForm();
  const [open, setOpen] = useState(!picked && form.ask !== false);
  return (
    <Popover
      label="换个样子"
      trigger="换个样子"
      className="ui-button ui-button-quiet tree-looks"
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next && !picked && form.ask !== false) setForm(form.id);
      }}
    >
      <p className="tree-looks-title">{picked ? "换个样子" : "你想把做过的事放在哪里？"}</p>
      <div className="tree-looks-list">
        {FORMS.map((one) => (
          <button key={one.id} type="button" aria-pressed={one.id === form.id} onClick={() => {
              setForm(one.id);
              setOpen(false);
            }}
          >
            <Preview form={one} items={itemsOf(one)} seed={seed} />
            {one.name}
          </button>
        ))}
      </div>
    </Popover>
  );
}
