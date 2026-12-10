type Task = { at: number; order: number; run: (at: number) => void; presentation: boolean }

export class ActionQueue {
  #tasks: Task[] = []
  #order = 0
  now = 0

  schedule(at: number, run: Task['run'], presentation = false) {
    this.#tasks.push({ at: Math.max(this.now, at), order: this.#order++, run, presentation })
  }

  get next() {
    return this.#tasks.length ? Math.min(...this.#tasks.map(task => task.at)) : Infinity
  }

  advance(limit: number, frameBound = false) {
    if (limit < this.now) return
    for (;;) {
      if (frameBound) {
        for (const task of this.#tasks) if (task.presentation && task.at < limit) task.at = limit
      }
      let index = -1
      for (const [i, task] of this.#tasks.entries()) {
        if (task.at > limit) continue
        const best = this.#tasks[index]
        if (!best || task.at < best.at || (task.at === best.at && task.order < best.order)) index = i
      }
      if (index < 0) break
      const [task] = this.#tasks.splice(index, 1)
      this.now = task.at
      task.run(task.at)
    }
    this.now = limit
  }
}

export class SessionClock {
  #since: number
  #elapsed = 0
  paused = false

  constructor(at: number) { this.#since = at }

  read(at: number) { return this.#elapsed + (this.paused ? 0 : Math.max(0, at - this.#since)) }

  pause(at: number) {
    this.#elapsed = this.read(at)
    this.paused = true
  }

  resume(at: number) {
    if (!this.paused) return
    this.#since = at
    this.paused = false
  }
}
