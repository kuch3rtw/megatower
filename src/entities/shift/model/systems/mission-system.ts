// A dependency may expose commands, but only its owner can assign its fields.
type Context<T> = {
  readonly [K in keyof T]: T[K] extends (...args: never[]) => unknown ? T[K] : Readonly<T[K]>;
};

// A prediction can copy state between systems without replacing the owning session.
export abstract class SessionSystem<Dependencies> {
  readonly #context: Context<Dependencies>;
  constructor(context: Context<Dependencies>) { this.#context = context; }
  protected get context() { return this.#context; }
}
