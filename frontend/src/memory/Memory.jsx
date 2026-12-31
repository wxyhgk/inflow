import { useCallback, useRef, useState } from "react";
import { iconSource } from "../icons/art.js";
import { api } from "./api.js";
import { useApp } from "../lib/app.jsx";
import { Slot } from "../lib/parts.jsx";
import { isStill, morph } from "../motion/index.js";
import { useTheme } from "../themes/index.jsx";
import { Button, Confirm, ErrorNote, Overlay } from "../ui/index.js";
import { day, isWeb, MAX_BYTES } from "./media.js";
import "./memory.css";

// 点开一件事：从它所在的圆里展开成整个画面，关上时收回去。
//   item  后端的 Item，另带图标 key 和 done    onLit(id)  在这里点亮了它    from() → {x, y, r}，那个圆此刻的位置，找不到时返回 null
export default function Memory({ item, from, onLit, onClose }) {
  const { bump, toast } = useApp();
  const { theme } = useTheme();
  const popup = useRef(null);
  const closing = useRef(false);
  const picker = useRef(null);
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [removing, setRemoving] = useState(false);
  const media = item.media ?? [];
  const at = Math.min(index, media.length - 1);
  const shown = media[at];

  // 弹层挂上去的那一刻就开始展开，不会先闪一下整屏
  const unfold = useCallback((node) => {
    popup.current = node;
    const spot = node && from();
    if (spot) morph(node, spot, theme.motion.morph);
  }, []);

  async function close() {
    if (closing.current) return;
    closing.current = true;
    const spot = from();
    if (spot) await morph(popup.current, spot, theme.motion.morph, true);
    onClose();
  }

  // 做到了：先收回去，再在原地亮起来
  async function light() {
    setError(null);
    setBusy(true);
    try {
      await close();
      onLit(item.id);
      await api.updateItem(item.id, { status: "done" });
      bump();
    } catch (failure) {
      toast(failure.message, "error");
    }
  }

  async function add(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    setError(null);
    if (file.size > MAX_BYTES) {
      setError({ message: "文件太大，最多 200 MB。" });
      return;
    }
    setBusy(true);
    try {
      await api.addMedia(item.id, file);
      setIndex(media.length);
      bump();
    } catch (failure) {
      setError(failure);
    }
    setBusy(false);
  }

  async function remove() {
    setError(null);
    try {
      await api.deleteMedia(shown.id);
      bump();
    } catch (failure) {
      setError(failure);
    }
    setRemoving(false);
  }

  return (
    <Overlay
      ref={unfold}
      className="memory"
      label={item.title}
      onClose={close}
      onClick={(event) => {
        // 确认框也是从这里弹出来的，它的点击不算「点外面」
        if (popup.current.contains(event.target) && !event.target.closest("[data-keep]")) close();
      }}
    >
      <Button className="memory-close" data-keep onClick={close}>
        关闭
      </Button>
      <figure className="memory-view">
        {!shown && <img data-keep className="memory-scene" src={iconSource(item.key, theme)} alt="" />}
        {shown?.kind === "image" && <img data-keep key={shown.id} src={shown.url} alt={shown.caption || item.title} />}
        {shown?.kind === "video" && (
          <video
            data-keep
            key={shown.id}
            src={shown.url}
            aria-label={shown.caption || item.title}
            autoPlay={!isStill()}
            muted
            playsInline
            controls
          />
        )}
        {shown?.credit && (
          <figcaption data-keep>
            来源：
            {isWeb(shown.source_url) ? (
              <a href={shown.source_url} target="_blank" rel="noreferrer">
                {shown.credit}
              </a>
            ) : (
              shown.credit
            )}
          </figcaption>
        )}
      </figure>
      <div className="memory-words" data-keep>
        <h2>{item.title}</h2>
        <p className="memory-day">{day(item.completed_on)}</p>
        {(shown?.caption || item.note) && <p>{shown?.caption || item.note}</p>}
        <Slot name="memory.words" item={item} />
        {error && <ErrorNote error={error} />}
        <div className="memory-actions">
          {media.length > 1 && (
            <Button onClick={() => setIndex((at + 1) % media.length)}>
              {at + 1 < media.length ? "下一段" : "回到第一段"}（{at + 1}/{media.length}）
            </Button>
          )}
          {item.done === false && (
            <Button variant="primary" busy={busy} onClick={light}>
              做到了，点亮它
            </Button>
          )}
          {item.done === false && <Slot name="memory.open" item={item} />}
          <Button variant={shown || item.done === false ? "quiet" : "primary"} busy={busy} onClick={() => picker.current.click()}>
            {busy ? "正在放进去" : shown ? "放进另一段" : "放一段视频或照片"}
          </Button>
          {shown && <Button onClick={() => setRemoving(true)}>移除这一段</Button>}
        </div>
        <input ref={picker} type="file" hidden aria-label="选择视频或照片" accept="image/*,video/*" onChange={add} />
      </div>
      <Confirm
        open={removing}
        title="移除这一段？"
        body="文件会从这台电脑上的记录里删掉，无法撤销。你自己存的原文件不受影响。"
        confirmLabel="移除"
        danger
        onConfirm={remove}
        onCancel={() => setRemoving(false)}
      />
    </Overlay>
  );
}
