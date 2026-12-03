"use client";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type SelectHTMLAttributes,
} from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";

type Props = Pick<
  SelectHTMLAttributes<HTMLSelectElement>,
  | "className"
  | "value"
  | "defaultValue"
  | "name"
  | "onChange"
  | "children"
  | "aria-label"
  | "disabled"
>;
export function Select(props: Props) {
  const native = useRef<HTMLSelectElement>(null),
    trigger = useRef<HTMLButtonElement>(null),
    menu = useRef<HTMLDivElement>(null);
  const listId = useId();
  const [label, setLabel] = useState(""),
    [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false),
    [active, setActive] = useState(0);
  const search = useRef({ text: "", time: 0 });
  function sync() {
    setLabel(native.current?.selectedOptions[0]?.label || "");
  }
  useLayoutEffect(() => {
    sync();
    setReady(true);
  }, [props.value, props.children, props.defaultValue]);
  useEffect(() => {
    const form = native.current?.form;
    const reset = () => queueMicrotask(sync);
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, []);
  const options =
    open && native.current ? Array.from(native.current.options) : [];
  function show() {
    setActive(Math.max(0, native.current?.selectedIndex ?? 0));
    setOpen(true);
  }
  function choose(index: number) {
    const field = native.current;
    if (!field || !field.options[index] || field.options[index].disabled)
      return;
    if (field.selectedIndex !== index) {
      field.selectedIndex = index;
      field.dispatchEvent(new Event("change", { bubbles: true }));
      sync();
    }
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }
  useLayoutEffect(() => {
    if (!open) return;
    const button = trigger.current!,
      list = menu.current!;
    const place = () => {
      const r = button.getBoundingClientRect(),
        gap = 6;
      const below = window.innerHeight - r.bottom - 12,
        above = r.top - 12;
      const upwards = below < Math.min(list.scrollHeight, 280) && above > below;
      list.style.width =
        Math.min(Math.max(170, r.width), innerWidth - 16) + "px";
      list.style.maxHeight =
        Math.max(50, Math.min(280, upwards ? above : below)) + "px";
      list.style.left =
        Math.max(8, Math.min(r.left, innerWidth - list.offsetWidth - 8)) + "px";
      list.style.top =
        (upwards ? r.top - gap - list.offsetHeight : r.bottom + gap) + "px";
    };
    const away = (event: PointerEvent) => {
      if (
        !button.contains(event.target as Node) &&
        !list.contains(event.target as Node)
      )
        setOpen(false);
    };
    place();
    window.addEventListener("resize", place);
    document.addEventListener("scroll", place, true);
    document.addEventListener("pointerdown", away, true);
    return () => {
      window.removeEventListener("resize", place);
      document.removeEventListener("scroll", place, true);
      document.removeEventListener("pointerdown", away, true);
    };
  }, [open]);
  useLayoutEffect(() => {
    const list = menu.current,
      row = list?.children[active] as HTMLElement | undefined;
    if (!list || !row) return;
    if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop;
    else if (
      row.offsetTop + row.offsetHeight >
      list.scrollTop + list.clientHeight
    )
      list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight;
  }, [active, open]);
  function key(e: KeyboardEvent<HTMLButtonElement>) {
    const field = native.current;
    if (!field) return;
    if (e.key === "Escape" && open) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      return;
    }
    if (e.key === "Tab") {
      setOpen(false);
      return;
    }
    if (["Enter", " "].includes(e.key)) {
      e.preventDefault();
      if (open) choose(active);
      else show();
      return;
    }
    const last = field.options.length - 1,
      index = open ? active : field.selectedIndex;
    let next;
    switch (e.key) {
      case "ArrowDown":
        next = Math.min(last, index + 1);
        break;
      case "ArrowUp":
        next = Math.max(0, index - 1);
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = last;
        break;
      default:
        if (e.key.length !== 1 || e.ctrlKey || e.altKey || e.metaKey) return;
        const now = Date.now();
        search.current = {
          text:
            (now - search.current.time < 650 ? search.current.text : "") +
            e.key.toLocaleLowerCase(),
          time: now,
        };
        next = Array.from(field.options).findIndex(
          (o) =>
            !o.disabled &&
            o.label.toLocaleLowerCase().startsWith(search.current.text),
        );
        if (next < 0) return;
    }
    if (field.options[next]?.disabled) {
      const step = e.key === "ArrowUp" || e.key === "End" ? -1 : 1;
      while (field.options[next]?.disabled) next += step;
      if (!field.options[next]) return;
    }
    e.preventDefault();
    setOpen(true);
    setActive(next);
  }
  return (
    <>
      <button
        ref={trigger}
        hidden={!ready}
        type="button"
        className={["bs-choice", props.className].filter(Boolean).join(" ")}
        disabled={props.disabled}
        role="combobox"
        aria-label={props["aria-label"]}
        aria-controls={open ? listId : undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-activedescendant={open ? listId + "-" + active : undefined}
        onBlur={() => setOpen(false)}
        onKeyDown={key}
        onClick={() => (open ? setOpen(false) : show())}
      >
        <span>{label}</span>
        <ChevronDown className="bs-chevron" aria-hidden="true" />
      </button>
      <select {...props} hidden={ready} ref={native} />
      {open &&
        createPortal(
          <div
            ref={menu}
            className="bs-options"
            id={listId}
            role="listbox"
            aria-label={
              props["aria-label"] ||
              trigger.current?.labels?.[0]?.textContent ||
              label
            }
          >
            {options.map((option, i) => (
              <div
                key={option.value}
                id={listId + "-" + i}
                role="option"
                aria-disabled={option.disabled || undefined}
                aria-selected={option.selected}
                data-active={active === i}
                onPointerMove={(e) => {
                  if (e.pointerType === "mouse" && !option.disabled)
                    setActive(i);
                }}
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  choose(i);
                }}
              >
                <span>{option.label}</span>
                {option.selected && <Check size={15} aria-hidden="true" />}
              </div>
            ))}
          </div>,
          trigger.current?.closest("dialog") || document.body,
        )}
    </>
  );
}
