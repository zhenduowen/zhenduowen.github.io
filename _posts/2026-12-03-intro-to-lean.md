---
title: A practical introduction to Lean 4 for mathematicians
description: Learn to read Lean 4 proof states, prove a theorem by induction, search for lemmas, and use Mathlib to prove inequalities.
date: 2026-12-03
author: Zhenduo
categories: [General]
tags: [General]
compress_html: false # Preserve indentation in Chirpy's highlighted code blocks.
published: true
---

Suppose a finite list of natural numbers has sum zero. Pick any entry. How do you know it is zero?

One argument bounds the entry between zero and the sum. Another separates the first entry from the rest of the list. Since the first entry and the sum of the remaining entries are both nonnegative, each must be zero. We can repeat the argument on the shorter list.

Lean is a proof assistant. As you write a proof, it shows you the hypotheses you can use and the statement you still have to prove. We will start with a two-line proof, then use induction to prove that **a list of natural numbers has sum zero if and only if every entry is zero**. We will also see how to find a lemma when we know what it should say but have no idea what Lean calls it.

On a first reading, keep the editor open through the [induction](#3-prove-the-equivalence-by-induction). To practice, try the [three exercises](#7-practice-on-three-new-goals). When you are writing a proof of your own, you can jump to [finding lemmas](#4-find-a-lemma-from-the-goal), [rewriting](#5-decide-when-to-compute-rewrite-or-simplify), [Mathlib](#8-use-mathlib-in-a-project), or the [quick reference](#9-quick-reference).

## 1. Write a first proof

### Set up the editor

Install VS Code and the official Lean 4 extension, then complete the extension's [setup guide](https://lean-lang.org/install/). This installs the tools we need, including Lake, Lean's project manager. Open a new terminal in the folder where you keep your projects and run

```bash
lake +v4.33.1 new FirstProofs lib
cd FirstProofs
```

The first command creates a project in a folder called `FirstProofs`. Its `lean-toolchain` file selects Lean 4.33.1, the version used here. In VS Code choose **File → Open Folder**, open the folder containing `lean-toolchain` and `lakefile.toml`, and create `ZeroSum.lean` alongside them.

Until the [Mathlib section](#8-use-mathlib-in-a-project), add the Lean examples to this file in order. They need no imports. Start by asking Lean to calculate the sum of the list with entries zero, two and zero.

```lean
#eval [0, 2, 0].sum
```

Place the cursor on this line. The **Infoview**, a panel beside the editor, should display `2`. If the panel is hidden, open the command palette and search for **Toggle InfoView**. You can also check the saved file from the terminal in `FirstProofs` with `lake env lean ZeroSum.lean`.

The blocks labeled **Lean** contain code you can enter. I will show the corresponding proof states separately so you can compare them with your Infoview.

### Work backward from the conclusion

Let `P` and `Q` be propositions. Suppose that `P` implies `Q` and that `P` holds. We want to prove `Q`. To enter `→` in VS Code, type `\to` followed by a space. You can also write `->`.

```lean
example (P Q : Prop) (hPQ : P → Q) (hP : P) : Q := by
  apply hPQ
  exact hP
```

Read the first line up to `:=`. The group `(P Q : Prop)` introduces two propositions. The next two groups name the hypotheses `hPQ` and `hP`. The initial `h` is a convention for a hypothesis or proof. The final `: Q` specifies the conclusion. The keyword `example` asks Lean to check the result without giving it a name. The proof follows `:=`.

The word `by` starts an indented block of instructions called **tactics**. Place the cursor just after `by`. The Infoview shows the following *proof state*.

```text
P Q : Prop
hPQ : P → Q
hP : P
⊢ Q
```

The lines above `⊢` list the objects and hypotheses available to us, called the *local context*. The proposition to the right of `⊢` is the *goal*. Which hypothesis has `Q` as its conclusion?

Move the cursor to the end of `apply hPQ`. Since `hPQ` proves `Q` given a proof of `P`, it suffices to prove `P`. The goal has changed to `⊢ P`. We already have `hP : P`, so `exact hP` closes the goal. Move the cursor back and forth across the two lines to see the difference between reducing a goal and solving it.

### Read the same proof as a function

In Lean, a **term** is an expression such as a number, a function, or a proof. The notation `t : A` says that the term `t` has type `A`. For instance, `Nat` is the type of natural numbers, including zero. We can define a function that adds one to a natural number and ask Lean about it.

```lean
def addOne : Nat → Nat := fun n => n + 1

#check addOne
#check addOne 4
#eval addOne 4
```

The command `def` gives a name to a value. The type `Nat → Nat` specifies the input and output types. The expression `fun n => n + 1` defines a function. For each input `n`, it returns `n + 1`. Function application uses a space, so `addOne 4` means what we would usually write as `addOne(4)`. The two `#check` commands report `Nat → Nat` and `Nat` respectively. The `#eval` command computes `5`.

Now compare the function with our implication.

| Function             | Input     | Result           |
| -------------------- | --------- | ---------------- |
| `addOne : Nat → Nat` | `4 : Nat` | `addOne 4 : Nat` |
| `hPQ : P → Q`        | `hP : P`  | `hPQ hP : Q`     |

A declaration `P : Prop` introduces a proposition without assuming it holds. A declaration `hP : P` gives us a proof of it. Lean treats a proposition as the type of its proofs. Thus the input to `hPQ` is a **proof** of `P`, and its output is a proof of `Q`. This is the [propositions-as-types interpretation](https://lean-lang.org/theorem_proving_in_lean4/Propositions-and-Proofs/).

We can now write the entire proof as one application. The keyword `theorem` gives the result a name we can use later.

```lean
theorem useImplication (P Q : Prop) (hPQ : P → Q) (hP : P) : Q :=
  hPQ hP

#check useImplication
```

In the first proof we worked backward from `Q` to `P`. Here we start with `hP` and obtain `hPQ hP`. The tactics in the first proof constructed a proof term for us. In both cases Lean's kernel checks that the term has the required type.

## 2. Express a mathematical statement

### Lists and membership

Let `xs : List Nat` be a finite list of natural numbers. There are two ways to build a list. The empty list is `[]`. Given a natural number `a` and a list `xs`, the list `a :: xs` starts with `a` and continues with `xs`. We call `a` its *head* and `xs` its *tail*. For example, `[0, 2, 0]` abbreviates `0 :: (2 :: (0 :: []))`. The expression `xs.sum` means `List.sum xs`.

For a natural number `x`, write `x ∈ xs` to say that `x` occurs in `xs`. The statement that every entry of `xs` is zero is a proposition about `xs`. We give it a name. Enter `∀` with `\forall` and `∈` with `\in`, each followed by a space.

```lean
def AllZero (xs : List Nat) : Prop :=
  ∀ x ∈ xs, x = 0

#check AllZero
#print AllZero
```

The type of `AllZero` is `List Nat → Prop`. A function that assigns a proposition to each input is called a **predicate**. Defining the predicate leaves open which lists satisfy it. The command `#print` shows its definition, including the expansion of the bounded quantifier.

```text
∀ (x : Nat), x ∈ xs → x = 0
```

Here `=` expresses equality, while `:=` supplies a definition or proof. To prove the universal statement, take an arbitrary natural number `x`, assume it belongs to the list, and prove it is zero. To *use* a proof `h : AllZero xs`, give it just those two arguments.

```lean
example (xs : List Nat) (h : AllZero xs) (x : Nat) (hx : x ∈ xs) :
    x = 0 := by
  exact h x hx
```

Function applications group to the left. First `h x` proves `x ∈ xs → x = 0`. Then `(h x) hx` proves `x = 0`. Arrows group to the right, so for types `A`, `B` and `C`, the type `A → B → C` means `A → (B → C)`.

### Why the type of a proof can depend on its input

The conclusion of `h x` mentions the number `x` we supplied. Even the elementary statement that every natural number equals itself has this feature.

```lean
theorem selfEquality : ∀ n : Nat, n = n :=
  fun n => Eq.refl n

#check selfEquality 3
#check selfEquality 5
```

For each natural number `n`, reflexivity gives `Eq.refl n : n = n`. The dot in `Eq.refl` is part of a qualified name. It identifies the declaration `refl` in the namespace `Eq`, which groups declarations about equality. The two applications have different types, `3 = 3` and `5 = 5`. Lean writes the type of `selfEquality` either as `∀ n : Nat, n = n` or as `(n : Nat) → n = n`. The latter notation makes the dependence of the result type on the input explicit. This is a **dependent function type**.

<details markdown="1">
<summary>Another example of dependence, with finite sequences</summary>

The same idea applies to data. For a natural number `n`, the type `Fin n` consists of indices from zero up to but excluding `n`. A function on those indices represents a sequence of length `n`.

```lean
def zeroSequence (n : Nat) : Fin n → Nat :=
  fun _ => 0

#check zeroSequence 3
#check zeroSequence 5
```

The underscore marks an unused index. The first result has type `Fin 3 → Nat` and the second `Fin 5 → Nat`. In both examples, supplying the argument determines the type of the result. This is the sense in which Lean's type theory is [dependent](https://lean-lang.org/theorem_proving_in_lean4/Dependent-Type-Theory/).

</details>

### The ordinary proof

For any list `xs : List Nat`, our claim is `xs.sum = 0 ↔ AllZero xs`. The symbol `↔` (type `\iff`) means “if and only if.” The assumption on the entries matters. Over the integers, `[-1, 1]` has sum zero although neither entry is zero.

We proceed by induction on the list. The empty list has sum zero, and it has no entry that could violate the condition. For the induction step, suppose the equivalence holds for the tail `xs`. The sum of `a :: xs` is `a + xs.sum`.

**From the sum to the entries.** If this sum is zero, both summands are zero because they are natural numbers. Thus the head is zero, and the forward implication of the induction hypothesis tells us that every entry of the tail is zero. Every entry of the whole list falls into at least one of these two cases.

**From the entries to the sum.** If every entry is zero, the head is zero. Each entry of the tail belongs to the whole list, so every entry of the tail is zero. By the reverse implication of the induction hypothesis the tail has sum zero. Adding the head gives zero.

We used the induction hypothesis twice, once in each direction. For propositions `P` and `Q` and a proof `e : P ↔ Q`, the expression `e.mp : P → Q` gives the forward direction and `e.mpr : Q → P` gives the reverse direction. To choose a direction, look at which conclusion you need.

## 3. Prove the equivalence by induction

### Find the arithmetic in the library

The ordinary proof uses two facts about addition. We need a rule for the sum of a nonempty list and a characterization of when a sum of two natural numbers is zero. Here are the names of the two lemmas. We will [practice finding lemmas](#4-find-a-lemma-from-the-goal) shortly.

```lean
#check List.sum_cons
#check Nat.add_eq_zero_iff
```

The first command gives the following type, split over two lines here.

```text
List.sum_cons.{u} {α : Type u} [Add α] [Zero α] {a : α} {l : List α} :
  (a :: l).sum = a + l.sum
```

**Read the conclusion first.** It says exactly what we need about the sum of a list with head `a` and tail `l`. The parameters explain why Lean can use the same lemma for many types of entries.

- In the `List` namespace, `sum_cons` is a lemma about lists with an arbitrary element type `α`. Familiar types such as `Nat` belong to the universe `Type`, short for `Type 0`. The level `u` in `Type u` lets the lemma work in other universes too.
- Braces mark **implicit arguments**. When we rewrite `(a :: xs).sum`, Lean can infer the head, the tail and the element type `Nat`. Parentheses, as in `(xs : List Nat)` in `AllZero`, mark an **explicit argument** we normally supply ourselves.
- Square brackets mark **instance arguments**. The type classes `Add` and `Zero` specify operations a type can carry. Lean looks for instances supplying addition and zero for the element type. Here it finds the usual ones on `Nat`.

To see a concrete instance of the first lemma, supply the implicit arguments by name. Try `#check List.sum_cons (a := 1) (l := [2, 3])`. Lean displays the equality `[1, 2, 3].sum = 1 + [2, 3].sum`.

For natural numbers `n` and `m`, the second lemma says `(n + m = 0) ↔ (n = 0 ∧ m = 0)`. The symbol `∧` means “and.”

### Practice splitting a goal

Before the induction, try exchanging the two parts of a conjunction. Given a proof of `P ∧ Q`, we want a proof of `Q ∧ P`. Type `\and` for `∧`, `\langle` and `\rangle` for `⟨` and `⟩`, and `\cdot` for the bullet `·`.

```lean
example (P Q : Prop) : P ∧ Q → Q ∧ P := by
  intro h
  obtain ⟨hp, hq⟩ := h
  constructor
  · exact hq
  · exact hp
```

To prove the implication, `intro h` assumes its premise. The next line unpacks the conjunction into `hp : P` and `hq : Q`. Place the cursor after `constructor`. The goal has split into `⊢ Q` and `⊢ P`. Each bullet `·` focuses on one goal. We could also supply the pair of proofs at once by replacing the last three lines with `exact ⟨hq, hp⟩`.

### The complete proof

Add this theorem below the definition of `AllZero` in `ZeroSum.lean`. The comments beginning with `--` mark the two directions of the equivalence. Notice how the bullets line up. The inner bullets cover the head and tail cases of the forward direction.

```lean
theorem sum_eq_zero_iff_all_zero (xs : List Nat) :
    xs.sum = 0 ↔ AllZero xs := by
  induction xs with
  | nil => simp [AllZero]
  | cons a xs ih =>
    rw [List.sum_cons, Nat.add_eq_zero_iff]
    constructor
    -- From the sum to the entries.
    · intro h
      obtain ⟨ha, hs⟩ := h
      change ∀ x ∈ a :: xs, x = 0
      intro x hx
      rcases List.mem_cons.mp hx with hxa | hxs
      · calc
          x = a := hxa
          _ = 0 := ha
      · exact ih.mp hs x hxs
    -- From the entries to the sum.
    · intro hall
      have ha : a = 0 := hall a List.mem_cons_self
      refine ⟨ha, ?_⟩
      apply ih.mpr
      intro x hx
      apply hall x
      exact List.mem_cons_of_mem a hx
```

To work through the proof, put the cursor at the end of each tactic line. Before moving to the next line, try to predict which fact will appear in the context or which goal will change. The displays below are excerpts from the Infoview.

### What does induction give us?

The tactic `induction xs with` gives a case for each way of building the list. The vertical bar begins a branch and `=>` introduces its proof. In the `nil` case the empty sum is zero. Unfolding `AllZero []` gives a universal statement whose membership premise is always false. The simplifier `simp` knows the rules for the empty sum and membership in the empty list. We include `[AllZero]` to tell it to unfold our definition too.

In the `cons` case we name the head `a`, the tail `xs` and the induction hypothesis `ih`. Compare the last two lines of the proof state.

```text
case cons
a : Nat
xs : List Nat
ih : xs.sum = 0 ↔ AllZero xs
⊢ (a :: xs).sum = 0 ↔ AllZero (a :: xs)
```

The name `xs` now refers to the tail. We can use `ih` for that shorter list. Our goal concerns the longer list `a :: xs`.

The tactic `rw` rewrites the goal using the supplied rules in order. The equality `List.sum_cons` replaces the sum on the left by `a + xs.sum`. The equivalence `Nat.add_eq_zero_iff` then replaces the proposition that this sum is zero by a conjunction.

```text
⊢ a = 0 ∧ xs.sum = 0 ↔ AllZero (a :: xs)
```

The outermost connective is `↔`. Here `constructor` opens two goals, one for each implication. The first bullet takes up the forward direction.

### How do we prove something about every entry?

The goal is `(a = 0 ∧ xs.sum = 0) → AllZero (a :: xs)`. As in the shorter example, `intro h` assumes the premise and `obtain ⟨ha, hs⟩ := h` unpacks the conjunction.

```text
ha : a = 0
hs : xs.sum = 0
⊢ AllZero (a :: xs)
```

To know what to introduce next, read the definition of `AllZero`. The line `change ∀ x ∈ a :: xs, x = 0` makes it visible. Lean accepts `change` because the two forms agree by unfolding the definition. Here you can delete that line and the proof still works. The tactic `intro x hx` can see through the definition on its own.

We now have an arbitrary natural number `x` and a proof `hx : x ∈ a :: xs`. The goal is `x = 0`. There is no reason yet to choose between `ha` and `hs`. We need to know how `x` belongs to the list.

The lemma `List.mem_cons` says that `x ∈ (a :: xs) ↔ (x = a ∨ x ∈ xs)`, where `∨` means “or” (type `\or`). Its forward direction `List.mem_cons.mp` turns `hx` into a proof of that disjunction. The tactic `rcases` separates the alternatives. In `hxa | hxs`, the bar separates the names of the proofs available in the two cases.

**Head case.** We have `hxa : x = a` and `ha : a = 0`. The `calc` block chains these equalities by transitivity. Each line gives an equality followed by its justification after `:=`. In the second line, `_` stands for the preceding right-hand side, `a`.

**Tail case.** We have `hxs : x ∈ xs`. Since `hs` is about the sum of the tail, we can now use `ih`. Read the term in `exact ih.mp hs x hxs` one application at a time.

| Expression       | What it proves            |
| ---------------- | ------------------------- |
| `ih.mp`          | `xs.sum = 0 → AllZero xs` |
| `ih.mp hs`       | `AllZero xs`              |
| `ih.mp hs x`     | `x ∈ xs → x = 0`          |
| `ih.mp hs x hxs` | `x = 0`                   |

This is the same operation as `hPQ hP` in our first proof. The result of each application tells us which argument to supply next.

### How do we recover the sum?

For the converse, `intro hall` gives us `hall : AllZero (a :: xs)`. We need to prove `a = 0 ∧ xs.sum = 0`. To extract the first equality, apply `hall` to `a`. The type of `hall a` is `a ∈ a :: xs → a = 0`. The lemma `List.mem_cons_self` proves precisely this membership. The tactic `have` gives the resulting equality a local name, `ha`.

A proof of a conjunction consists of a pair of proofs. Earlier we unpacked a pair with `obtain`. Now `refine ⟨ha, ?_⟩` builds a pair, using `ha` for the first part and leaving a hole `?_` for the second. The hole becomes our goal.

```text
ih : xs.sum = 0 ↔ AllZero xs
hall : AllZero (a :: xs)
ha : a = 0
⊢ xs.sum = 0
```

**Try a wrong step.** Temporarily replace `apply ih.mpr` with `exact ih`. Lean reports a type mismatch.

```text
ih
has type
  xs.sum = 0 ↔ AllZero xs
but is expected to have type
  xs.sum = 0
```

The goal occurs on the left of the equivalence. We need the implication *ending* there, namely `ih.mpr : AllZero xs → xs.sum = 0`. Restore `apply ih.mpr`. Just as `apply hPQ` replaced `Q` by `P`, this replaces the desired equality by `AllZero xs`.

After `intro x hx`, the goal is `x = 0`. We know `hall x` ends in this equality. What premise will `apply hall x` leave?

```text
x : Nat
hx : x ∈ xs
⊢ x ∈ a :: xs
```

All that remains is the fact that an entry of the tail belongs to the whole list. This is a good place to let Lean suggest a lemma.

## 4. Find a lemma from the goal

### Ask Lean for a proof

Replace the last line of the induction proof with `exact?` at the same indentation. The question mark is part of the tactic's name. It asks Lean to search for a term that closes the current goal. Put the cursor on `exact?` and look for **Try this** in the Infoview. In Lean 4.33.1 the suggestion here is `exact List.mem_cons_of_mem a hx`. Restore that line and inspect the lemma outside the theorem.

```lean
#check List.mem_cons_of_mem
```

The first explicit argument is the new head. The next is a proof of membership in the tail. Lean infers the entry and tail from the type of `hx`. The suggested term therefore proves exactly the missing inclusion.

If you know part of a name, type `#check List.mem_` outside the proof, inspect the completions, then delete the unfinished line. Hover over a declaration to see its type or use **Go to Definition** to read its source. If you have a goal but no name, `apply?` can also suggest steps that leave subgoals. Check that the remaining goals are easier than the one you started with.

### Can Lean find the whole theorem?

So far we have used search to finish a small step. What happens if we ask it to solve the original problem? Try this below the completed proof.

```lean
example (xs : List Nat) : xs.sum = 0 ↔ AllZero xs := by
  unfold AllZero
  exact?
```

First comment out `unfold AllZero` by putting `--` in front of it. With the declarations so far, Lean suggests our own theorem, `exact sum_eq_zero_iff_all_zero xs`. Restore the line. Now the goal says explicitly that every member of the list is zero, and Lean suggests a library theorem. Search results can change with the version, imports and declarations in scope.

```lean
#check List.sum_eq_zero_iff_forall_eq_nat

example (xs : List Nat) : xs.sum = 0 ↔ AllZero xs :=
  List.sum_eq_zero_iff_forall_eq_nat
```

Why does the last proof work without `unfold`? The library conclusion uses `∀ (x : Nat), x ∈ xs → x = 0`. Lean can check that this is what `AllZero xs` means. **Finding a proof and checking a proposed proof are different tasks.** Exposing a definition can help the search even when the checker can already see through it.

There is also a small difference in how we use the two theorems. Our theorem declares `(xs : List Nat)`, so we supply `xs` explicitly. The library theorem declares `{xs : List Nat}`, so Lean infers it from the goal.

## 5. Decide when to compute, rewrite or simplify

### Two equalities that look equally easy

Let `n` be a natural number. Both `n + 0 = n` and `0 + n = n` are true. Why might we need a library lemma for just one of them?

```lean
example (n : Nat) : n + 0 = n := by
  rfl

example (n : Nat) : 0 + n = n := by
  rw [Nat.zero_add]
```

Replace `rw [Nat.zero_add]` with `rfl`. Lean accepts the first proof and rejects the second.

Lean's definition of addition on natural numbers recurses on the **second** argument. With zero in that position, `n + 0` reduces to `n` even when `n` is unknown. When two expressions agree by the computation rules Lean uses to check types, they are *definitionally equal*. In the first example, after reduction the two sides coincide, so reflexivity (`rfl`) proves the equality.

In `0 + n` the second argument is a variable. Lean cannot tell whether to use the zero or successor case of the definition. The equality `0 + n = n` holds *propositionally*, and we need a proof that goes beyond reduction. The lemma `Nat.zero_add` supplies one. Restore `rw [Nat.zero_add]` to rewrite the left side to `n`. The tactic closes the resulting reflexive equality. You could also use `exact Nat.zero_add n` directly.

This explains the restriction on `change` in the induction proof. It can expose what a definition means. To replace an expression using a proved equality, use `rw`.

### Rewrite a goal or a hypothesis

Suppose `m` and `n` are natural numbers, `h` proves `m = n`, and `hm` proves `m + 1 = 4`. We want `n + 1 = 4`. We can move the goal toward `hm`, or move `hm` toward the goal.

```lean
example (m n : Nat) (h : m = n) (hm : m + 1 = 4) : n + 1 = 4 := by
  rw [← h]
  exact hm

example (m n : Nat) (h : m = n) (hm : m + 1 = 4) : n + 1 = 4 := by
  rw [h] at hm
  exact hm
```

In the first proof we want to replace `n` by `m`, so we read `h` from right to left. Enter `←` with `\leftarrow`. In the second proof we replace `m` by `n` in the hypothesis. If we no longer need two names, `subst m` uses the equality to eliminate `m` throughout the context and the goal. Try it in place of `rw [h] at hm`.

Two other common arguments involve functions. Given a function `f` and a proof `h` that its inputs are equal, `congrArg f h` proves that the corresponding outputs are equal. To prove that two functions are equal, `funext` reduces the goal to equality of their values at an arbitrary input.

```lean
example (f : Nat → Nat) (m n : Nat) (h : m = n) : f m = f n :=
  congrArg f h

example : (fun n : Nat => 0 + n) = (fun n => n) := by
  funext n
  exact Nat.zero_add n
```

### Choose between `rw` and `simp`

Suppose we prepend a zero to a list of sum zero. The sum is still zero. Here are two proofs.

```lean
example (xs : List Nat) (h : xs.sum = 0) : (0 :: xs).sum = 0 := by
  rw [List.sum_cons, h]

example (xs : List Nat) (h : xs.sum = 0) : (0 :: xs).sum = 0 := by
  simp [h]
```

Use `rw` when you know the intermediate expression you want, as we did when we exposed the addition in the induction step. Use `simp` when several routine reductions should leave a simpler goal. The [simplifier](https://lean-lang.org/doc/reference/latest/The-Simplifier/) repeatedly applies rules from its simplification set together with the ones you supply.

Try `simp? [h]` in the second proof. Here it suggests `simp only [List.sum_cons, h, Nat.add_zero]`. With `only`, you specify the rewrite rules to use in place of the usual collection. This can help when a larger simplification removes a term you wanted to keep.

## 6. Work with a witness or a contradiction

### What counts as a counterexample?

A counterexample to `AllZero xs` is a natural number `x` that belongs to `xs` and is nonzero. Compare the two bounded quantifiers.

| Statement         | Expanded form                 |
| ----------------- | ----------------------------- |
| `∀ x ∈ xs, x = 0` | `∀ (x : Nat), x ∈ xs → x = 0` |
| `∃ x ∈ xs, x ≠ 0` | `∃ (x : Nat), x ∈ xs ∧ x ≠ 0` |

The universal statement lets us *assume* membership when considering an arbitrary number. The existential statement requires us to *prove* membership for the number we choose. Enter `∃`, `≠` and `¬` with `\exists`, `\ne` and `\not`.

For any proposition `P`, its negation `¬ P` means `P → False`, where `False` is the proposition expressing a contradiction. In particular, `x ≠ 0` means `(x = 0) → False`. If the head `a` is nonzero, we can use `a` itself as a witness.

```lean
example (a : Nat) (xs : List Nat) (ha : a ≠ 0) :
    ∃ x ∈ a :: xs, x ≠ 0 := by
  exact ⟨a, List.mem_cons_self, ha⟩
```

The three entries give the witness, the membership proof and the proof of nonzero value. The notation abbreviates `⟨a, ⟨List.mem_cons_self, ha⟩⟩`. The inner pair proves the conjunction.

### Use a witness to rule out a zero sum

Suppose someone gives us such a witness for an arbitrary list. To prove that the sum is nonzero, assume it is zero. Our theorem then forces the chosen entry to be zero, contradicting the last part of the witness.

```lean
theorem sum_ne_zero_of_nonzero_entry (xs : List Nat)
    (h : ∃ x ∈ xs, x ≠ 0) : xs.sum ≠ 0 := by
  obtain ⟨x, hx, hne⟩ := h
  intro hsum
  have hall : AllZero xs := (sum_eq_zero_iff_all_zero xs).mp hsum
  exact hne (hall x hx)
```

The line `obtain` unpacks the same three components we just supplied. After `intro hsum` the goal is `False`. We have `hne : x ≠ 0`, a function that produces exactly this conclusion if we give it a proof of `x = 0`. The term `hall x hx` does so.

### Split into cases when no witness is given

Now suppose no nonzero entry exists. To prove the sum is zero, it suffices to prove that an arbitrary entry `x` is zero. If it is nonzero, we can construct the forbidden witness.

```lean
theorem sum_eq_zero_of_no_nonzero_entry (xs : List Nat)
    (hnone : ¬ (∃ x ∈ xs, x ≠ 0)) : xs.sum = 0 := by
  apply (sum_eq_zero_iff_all_zero xs).mpr
  intro x hx
  by_cases hzero : x = 0
  · exact hzero
  · have hbad : False := hnone ⟨x, hx, hzero⟩
    exact False.elim hbad
```

In the induction proof `rcases` used a disjunction we already had. Here `by_cases` lets us choose the proposition on which to split. Equality of natural numbers is decidable. In the first branch `hzero` proves `x = 0`. In the second it proves `x ≠ 0`, so `⟨x, hx, hzero⟩` contradicts `hnone`. From a proof of `False`, the elimination rule `False.elim` gives a proof of any proposition, here `x = 0`.

We have shown how to use a nonzero entry to rule out a zero sum. Does a nonzero sum guarantee that such an entry exists? We will prove this converse in the [Mathlib section](#8-use-mathlib-in-a-project).

## 7. Practice on three new goals

Try each problem in `ZeroSum.lean`. Copy the exercise block, replace `sorry` with your proof, then open the solution to compare. Lean temporarily accepts `sorry` with a warning, so it is useful when you want to work on one goal at a time. A proof containing `sorry` is incomplete. Check that the warnings are gone when you finish.

### 1. Recover one entry

If a list has sum zero, prove that any specified member is zero. Which direction of the equivalence gives you a function you can apply to the member?

```text
example (xs : List Nat) (hs : xs.sum = 0) (x : Nat) (hx : x ∈ xs) :
    x = 0 := by
  sorry
```

<details markdown="1">
<summary>Solution using the forward implication</summary>

```lean
example (xs : List Nat) (hs : xs.sum = 0) (x : Nat) (hx : x ∈ xs) :
    x = 0 := by
  exact (sum_eq_zero_iff_all_zero xs).mp hs x hx
```

After supplying `hs`, we have a proof of `AllZero xs`. Its next two arguments are `x` and `hx`.

</details>

### 2. Remove the head

Prove that if a nonempty list has sum zero, its tail has sum zero. Try rewriting the hypothesis while leaving the goal alone.

```text
example (a : Nat) (xs : List Nat) (h : (a :: xs).sum = 0) :
    xs.sum = 0 := by
  sorry
```

<details markdown="1">
<summary>Solution using a conjunction</summary>

```lean
example (a : Nat) (xs : List Nat) (h : (a :: xs).sum = 0) :
    xs.sum = 0 := by
  rw [List.sum_cons, Nat.add_eq_zero_iff] at h
  exact h.2
```

Now `h` proves `a = 0 ∧ xs.sum = 0`. The projections `h.1` and `h.2` select the first and second proofs respectively.

</details>

### 3. Compare a recursive definition with the library sum

We can define a sum ourselves by giving one equation for each way of building a list. Add this definition to the file.

```lean
def total : List Nat → Nat
  | [] => 0
  | a :: xs => a + total xs

#eval total [0, 2, 0]
```

The patterns on the left of `=>` distinguish the empty list from a head followed by a tail. In the second branch the recursive call is on the tail, a strictly smaller part of the input. This is why Lean accepts the [recursive definition](https://lean-lang.org/theorem_proving_in_lean4/Induction-and-Recursion/).

Both sums give `2` on this list. Prove they agree on every list. In the nonempty case, which term will the induction hypothesis let you replace?

```text
example (xs : List Nat) : total xs = xs.sum := by
  sorry
```

<details markdown="1">
<summary>Solution by induction</summary>

```lean
example (xs : List Nat) : total xs = xs.sum := by
  induction xs with
  | nil => rfl
  | cons a xs ih =>
    rw [total, ih, List.sum_cons]
```

On the empty list both sides compute to zero. In the second case `rw [total]` exposes `a + total xs`. The induction hypothesis replaces `total xs` by `xs.sum`, and `List.sum_cons` gives the same expression on the right.

</details>

## 8. Use Mathlib in a project

[**Mathlib**](https://leanprover-community.github.io/mathlib4_docs/) is a library of formalized mathematics and tactics. It gives us another way to answer our opening question. An entry of a list of natural numbers is at most the sum, and Mathlib already contains the lemma that proves this bound.

### Set up a separate file

Leave `ZeroSum.lean` as it is. From the `FirstProofs` directory, use `cd ..` to return to its parent. Then run the following commands. You will need Git and an internet connection.

```bash
lake +v4.33.1 new MoreProofs math-lax
cd MoreProofs
lake exe cache get
```

The `math-lax` [Lake template](https://lean-lang.org/doc/reference/latest/Build-Tools-and-Distribution/Lake/) creates a library project with the matching Mathlib dependency. The cache command retrieves precompiled files, which saves building the library locally. The first download can take a while.

Open the **MoreProofs** folder in VS Code. Create `Examples.lean` beside its `lakefile.toml`. Put the following block at the very top of this new file. Append the remaining examples in this section below it.

```lean
import Mathlib

#check List.le_sum_of_mem
```

An `import` makes the declarations of a module available in this file. Our earlier definitions belong to a different project, so we will use library lemmas directly. To check the saved file from the `MoreProofs` directory, run `lake env lean Examples.lean`. If the import fails, check that the open folder contains the new `lakefile.toml` with a `mathlib` dependency and that the cache command completed there.

### Supply the mathematical bound

Let `x` be an entry of a list `xs` of natural numbers. The conclusion of `List.le_sum_of_mem` is `x ≤ xs.sum`. If the sum is zero, we obtain `0 ≤ x ≤ 0`, so `x = 0`.

```lean
example (xs : List Nat) (hs : xs.sum = 0) (x : Nat) (hx : x ∈ xs) :
    x = 0 := by
  have hle : x ≤ xs.sum := List.le_sum_of_mem hx
  omega
```

Lean's `omega` tactic handles linear arithmetic over natural numbers and integers. Here it uses `hle`, `hs` and the fact that `x` is a natural number. Comment out the `have` line and inspect the failure. The missing step is the relation between membership and the sum. Restore that line to supply the bound.

### Prove existence by contradiction

Suppose the sum is nonzero. If there were no nonzero entry, every entry would have to be zero, forcing the sum to be zero. With Mathlib imported, we can express this argument using `by_contra`.

```lean
example (xs : List Nat) (hs : xs.sum ≠ 0) :
    ∃ x ∈ xs, x ≠ 0 := by
  by_contra hnone
  apply hs
  apply List.sum_eq_zero_iff_forall_eq_nat.mpr
  intro x hx
  by_contra hne
  exact hnone ⟨x, hx, hne⟩
```

The first `by_contra` assumes the negation of the existential goal and changes the goal to `False`. Since `hs` takes a proof of `xs.sum = 0` to a contradiction, `apply hs` leaves us with the equality. The reverse implication of the library theorem reduces it to a claim about each entry. The second `by_contra` assumes that the chosen entry is nonzero, giving us the witness that contradicts `hnone`.

Compare this argument with `intro hsum` in Section 6. To prove a negation we used its definition as an implication to `False`. To prove a general proposition from the impossibility of its negation, `by_contra` can use classical reasoning. This proof establishes existence without computing which entry to return.

### Prove an inequality over the reals

For real numbers `x` and `y`, we want to prove `2 * x * y ≤ x^2 + y^2`. The mathematical idea is that the square of their difference is nonnegative. We can separate that fact, the expansion of the square and the final rearrangement.

```lean
example (x y : ℝ) : 2 * x * y ≤ x^2 + y^2 := by
  have hs : 0 ≤ (x - y)^2 := sq_nonneg (x - y)
  have he : (x - y)^2 = x^2 - 2 * x * y + y^2 := by ring
  rw [he] at hs
  linarith
```

The lemma `sq_nonneg` supplies the inequality. The tactic `ring` proves the polynomial identity by putting both sides in a common form. After rewriting, `hs` says `0 ≤ x^2 - 2 * x * y + y^2`. At this point we can treat `x^2`, `x * y` and `y^2` as three quantities. The remaining inference is linear in those quantities, so `linarith` can finish it.

Use `norm_num` to evaluate numerical expressions, `positivity` to prove sign conditions from the form of an expression, and `aesop` to search for a proof using logical rules and available hypotheses. In the first example below, the annotation `: ℚ` selects rational division. Use `\Q` for the rationals, `\R` for the reals and `\le` for `≤`.

```lean
example : (3 / 4 : ℚ) + 1 / 4 = 1 := by
  norm_num

example (x : ℝ) : 0 < x^2 + 1 := by
  positivity

example (P Q : Prop) (h : P ∧ Q) : Q ∧ P := by
  aesop
```

The last example proves the same implication we worked through just before the induction. Compare `aesop` with the direct proof `exact ⟨h.2, h.1⟩`. The latter tells us at a glance which components have changed places.

## 9. Quick reference

### Choose the next step

Read the goal to the right of `⊢`. Look for a hypothesis with that conclusion. If none fits, inspect the outermost connective of the goal, then the hypotheses whose contents you have yet to use.

| What you see                                  | What to try                                                                              |
| --------------------------------------------- | ---------------------------------------------------------------------------------------- |
| A proof `h` of the whole goal                 | `exact h`                                                                                |
| A lemma `h` whose conclusion matches the goal | `apply h` and prove the premises                                                         |
| Part of a proof, with one piece missing       | `refine` with a hole `?_`                                                                |
| A goal `P → Q` or `¬ P`                       | `intro h` to assume `P`                                                                  |
| A goal `∀ x, …`                               | `intro x`                                                                                |
| A goal `P ∧ Q` or `P ↔ Q`                     | `constructor` and a bullet `·` for each part                                             |
| A hypothesis `h : P ∧ Q`                      | `obtain ⟨hp, hq⟩ := h`, or use `h.1` and `h.2`                                           |
| A hypothesis `h : P ↔ Q`                      | `h.mp` goes forward and `h.mpr` goes backward                                            |
| A goal `P ∨ Q`                                | `left` to prove `P` or `right` to prove `Q`                                              |
| A hypothesis `h : P ∨ Q`                      | `rcases h with hp                                                                        | hq` and handle both cases |
| A goal `∃ x, …` with witness `a`              | `refine ⟨a, ?_⟩`                                                                         |
| An existential hypothesis `h`                 | `obtain ⟨x, hx⟩ := h`                                                                    |
| A useful intermediate claim                   | `have` to name it and supply its proof                                                   |
| A list `xs`                                   | `cases xs` to distinguish its shapes, `induction xs` if you need the result for the tail |
| A hidden definition                           | `unfold AllZero` or `change` to a definitionally equal expression                        |
| An equality `h`                               | `rw [h]`, `rw [← h]`, or `rw [h] at hx`                                                  |
| A routine simplification                      | `simp`, `simp [h]`, or `simp?` to inspect the rules used                                 |
| A missing lemma                               | `exact?` for a complete proof or `apply?` for suggestions                                |

### Inspect a declaration

| Question                                             | Command                |
| ---------------------------------------------------- | ---------------------- |
| What is the type of this declaration?                | `#check List.sum_cons` |
| What is its definition?                              | `#print AllZero`       |
| What does this expression evaluate to?               | `#eval [0, 2, 0].sum`  |
| Which instance supplies addition on natural numbers? | `#synth Add Nat`       |

To use a short name for just one command, write `open List in` on the line before `#check sum_cons`. This brings the names in the `List` namespace into scope for that command. An `import` loads a module, while `open` lets you omit a namespace prefix on names already available.

### Diagnose a failed step

Start with the first error. Put the cursor just before the failing tactic and read the goal again. Later messages may disappear once you fix that step.

| Message or symptom               | What to check                                                                                                                  |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Type mismatch                    | Compare the actual and expected types. Is an argument missing? Do you need `.mp` or `.mpr`?                                    |
| Rewrite failed                   | Look for the left side of the rule in the goal. Check the direction and whether the expression occurs in a hypothesis instead. |
| Unsolved goals                   | Inspect every remaining goal. After `constructor` or `rcases`, check the bullets and indentation.                              |
| No goals to be solved            | The previous tactic already finished the goal. Remove the redundant step.                                                      |
| Unknown identifier               | Check spelling, namespace, imports and whether the name is local to another branch.                                            |
| Failed to synthesize an instance | Check which type Lean inferred for the operation. Try an explicit type annotation, as in `(3 / 4 : ℚ)`.                        |

### Enter symbols in VS Code

Type an abbreviation followed by a space. The extension maintains a [full list of abbreviations](https://github.com/leanprover/vscode-lean4/blob/master/lean4-unicode-input/src/abbreviations.json).

| Symbols         | Abbreviations in the same order |
| --------------- | ------------------------------- |
| `→` `←` `↔`     | `\to` `\leftarrow` `\iff`       |
| `∀` `∃` `∈`     | `\forall` `\exists` `\in`       |
| `∧` `∨` `¬` `≠` | `\and` `\or` `\not` `\ne`       |
| `⟨` `⟩` `·`     | `\langle` `\rangle` `\cdot`     |
| `≤` `≥` `α`     | `\le` `\ge` `\alpha`            |
| `ℕ` `ℤ` `ℚ` `ℝ` | `\N` `\Z` `\Q` `\R`             |

For the precise behavior of an individual tactic, consult the [Lean tactic reference](https://lean-lang.org/doc/reference/latest/Tactic-Proofs/Tactic-Reference/). For more practice, [Theorem Proving in Lean 4](https://lean-lang.org/theorem_proving_in_lean4/Quantifiers-and-Equality/) develops the logic of quantifiers and equality, and [Mathematics in Lean](https://leanprover-community.github.io/mathematics_in_lean/C02_Basics.html) works through algebra and inequalities in Mathlib.
