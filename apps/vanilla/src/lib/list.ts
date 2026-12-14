type Entry<T> = { el: HTMLElement; item: T }

const entries = new WeakMap<Element, Map<string | number, Entry<unknown>>>()

type ListOptions<T> = {
  key: (item: T) => string | number
  /** 新しく出てきた項目の要素を作る */
  create: (item: T) => HTMLElement
  /** 前からある項目の要素を、新しい値に合わせて直す */
  update: (el: HTMLElement, item: T) => void
}

/**
 * `container` の子を `items` に合わせる。キーが同じ項目の要素は作り直さずに使い回し、
 * なくなった項目の要素だけを消し、新しい項目の要素だけを作り、順番が違う要素だけを動かす。
 * `container` の子は、この関数だけが触る前提。
 */
export const reconcileList = <T>(
  container: HTMLElement,
  items: readonly T[],
  { key, create, update }: ListOptions<T>,
) => {
  const prev = (entries.get(container) ?? new Map()) as Map<string | number, Entry<T>>
  const next = new Map<string | number, Entry<T>>()

  for (const item of items) {
    const k = key(item)
    const found = prev.get(k)
    if (found) {
      if (found.item !== item) update(found.el, item)
      next.set(k, { el: found.el, item })
    } else {
      next.set(k, { el: create(item), item })
    }
  }

  for (const [k, { el }] of prev) {
    if (!next.has(k)) el.remove()
  }

  let cursor = container.firstElementChild
  for (const { el } of next.values()) {
    if (el === cursor) {
      cursor = cursor.nextElementSibling
    } else {
      container.insertBefore(el, cursor)
    }
  }

  entries.set(container, next as Map<string | number, Entry<unknown>>)
}

/** 値が変わったときだけ書き換える（同じ値の代入でも DOM の更新が走るのを避ける） */
export const setText = (el: Node, text: string) => {
  if (el.textContent !== text) el.textContent = text
}
