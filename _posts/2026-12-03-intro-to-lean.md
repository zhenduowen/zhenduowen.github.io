---
title: A brief Introduction to Lean4
description: Lean4 kickstarter.
date: 2026-12-03
author: Zhenduo
categories: [General, ]
tags: [General]
published: true
compress_html: false # Preserve indentation in Chirpy's highlighted code blocks.
---


Lean is a proof assistant built on dependent type theory. You express a mathematical statement as a type, then construct a proof that has that type. Lean's kernel checks the resulting proof. The connection between types, functions, and proofs explains both Lean's notation and its approach to theorem proving. [1]

## 1. Types, propositions, proofs, and dependent functions

### 1.1 Objects have types; propositions are types of proofs

A **term** is a Lean expression representing something, such as a number, a function, or a proof. The notation `t : A` means that the term `t` has type `A`. Types are themselves expressions and also have types. [2]

| Lean notation | How to read it                                          |
| ------------- | ------------------------------------------------------- |
| `n : Nat`     | `n` is a natural number; `Nat` contains `0, 1, 2, ...`. |
| `Nat : Type`  | `Nat` is a type in the universe `Type`.                 |
| `X : Type`    | `X` is an arbitrary type in that universe.              |
| `P : Prop`    | `P` is a proposition.                                   |
| `hP : P`      | `hP` is a proof of the proposition `P`.                 |

The last two lines distinguish a **statement** from its **proof**. Declaring `P : Prop` introduces a proposition without asserting that it holds. A declaration `hP : P` supplies, or assumes, a proof of it. Lean treats each proposition as the type of its proofs: to prove `P`, construct a term of type `P`. This is called the *propositions-as-types* interpretation. [3]

`Prop` and `Type` are universes: they classify types. Propositions belong to `Prop`, while familiar data types such as `Nat` belong to `Type`. Lean has a hierarchy of larger universes, but we will not need it here.

### 1.2 The arrow describes a function type

For types `A` and `B`, the expression `A → B` is the type of functions that accept a term of type `A` and return a term of type `B`. Thus, given `f : A → B` and `a : A`, the application `f a` has type `B`. Function application uses spaces: Lean writes `f a` where ordinary mathematics often writes `f(a)`. [4]

The same rule applies to propositions:

| Function        | Input     | Result       |
| --------------- | --------- | ------------ |
| `f : Nat → Nat` | `n : Nat` | `f n : Nat`  |
| `hPQ : P → Q`   | `hP : P`  | `hPQ hP : Q` |

Here `P` and `Q` are propositions. Since their terms are proofs, **`hPQ` accepts a proof of `P` and returns a proof of `Q`**. That is precisely how implication is used: assuming `P`, we can establish `Q`. The expression `P → Q` is itself a proposition. [3]

The function takes `hP` as its input, not the proposition `P` itself. Both sides of `→` specify types; the actual inputs and outputs are terms of those types.

For example, suppose `n : Nat` and `X : Type`. The type `Fin n` consists of the natural numbers strictly below `n`, so `Fin 3` has the three indices `0, 1, 2`. A function `f : Fin n → X` assigns an element `f i : X` to each index `i : Fin n`. It therefore represents a sequence of length `n` with entries in `X`. The arrow has exactly the same function-type meaning here. [5]

### 1.3 `→` and `->` describe a type; `=>` introduces a body

Consider this complete definition:

```lean
def addOne : Nat → Nat :=
  fun n => n + 1
```

`def addOne` names a function. After `:`, the expression `Nat → Nat` specifies its type. After `:=`, the expression `fun n => n + 1` constructs the function by specifying what it returns for an input `n`.

| Notation              | Role                                                    |
| --------------------- | ------------------------------------------------------- |
| `A → B` or `A -> B`   | A function type. The two spellings mean the same thing. |
| `fun x => expression` | A function whose value at `x` is `expression`.          |
| `:=`                  | Introduces the defining value or proof.                 |

Thus `fun n => n + 1` corresponds to the mathematical notation “`n` maps to `n + 1`.” The symbol `=>` separates the parameter from the function body; it is not implication. [4]

### 1.4 Dependent types: the type can depend on a value

The word **dependent** means that a type can depend on a term. We have already met an example: `Fin n` depends on the natural number `n`. Changing `n` changes which indices belong to the type.

This also allows the **result type of a function** to depend on its input. For example:

```lean
def zeroSequence (n : Nat) : Fin n → Nat :=
  fun _ => 0
```

The function `zeroSequence` takes a length `n` and returns a sequence of that length whose entries are all zero. The `_` marks an argument—the sequence index—that the body does not use.

| Application      | Type of the result |
| ---------------- | ------------------ |
| `zeroSequence 3` | `Fin 3 → Nat`      |
| `zeroSequence 5` | `Fin 5 → Nat`      |

Its full type is `(n : Nat) → (Fin n → Nat)`. The outer arrow binds the input name `n`, and the type to its right refers to that input. For a fixed `n`, the inner `Fin n → Nat` is an ordinary function type: the type of each entry is always `Nat`.

More generally, let `A` be a type and `B : A → Type` a family of types indexed by elements of `A`. A function with type `(x : A) → B x` returns a term of type `B x` when given `x`. If the result type is a fixed type `C`, then `(x : A) → C` is written `A → C`: the result type is independent of the input. [6]

This explains **universal quantification** too. The following are two ways to write the same proposition:

```text
∀ n : Nat, n = n
(n : Nat) → n = n
```

A proof takes an arbitrary natural number `n` and returns a proof of the particular proposition `n = n`. For example:

```lean
theorem selfEquality : ∀ n : Nat, n = n :=
  fun n => rfl
```

Here `rfl` supplies the reflexivity proof that a term equals itself. Applying `selfEquality` to `3` gives `selfEquality 3 : 3 = 3`; applying it to `5` gives a proof of `5 = 5`. The proof's type depends on the number supplied. Universal quantification is therefore represented by a dependent function type. [7]

Keep a predicate and a proof of a universal statement distinct. A predicate `Property : Nat → Prop` assigns a proposition `Property n` to each number. A proof `allHold : ∀ n : Nat, Property n` supplies a **proof** of that proposition for each number. Defining the predicate alone establishes none of those propositions.

### 1.5 Reading a complete theorem declaration

```lean
theorem useImplication (P Q : Prop) (hPQ : P → Q) (hP : P) : Q :=
  hPQ hP
```

Read this from left to right. `theorem useImplication` names the result. The group `(P Q : Prop)` introduces two arbitrary propositions. The next two groups introduce proofs of `P → Q` and `P`. The final `: Q` specifies the conclusion, and `:= hPQ hP` supplies its proof by applying the implication to the assumed proof of `P`.

The parameters are local to this declaration. The theorem does not establish `Q` without assumptions: its proof requires the supplied implication and proof of `P`.

Some reading conventions used throughout this introduction are:

| Notation             | Meaning                                                                          |
| -------------------- | -------------------------------------------------------------------------------- |
| `(x : A)`            | A named parameter of type `A`.                                                   |
| `f x y`              | Apply `f` to `x`, then apply the result to `y`: `(f x) y`.                       |
| `A → B → C`          | `A → (B → C)`; arrows group to the right.                                        |
| `x = y`              | The proposition that `x` equals `y`; this differs from the defining symbol `:=`. |
| `example ... := ...` | Check a declaration without giving the result a reusable name.                   |
| `-- comment`         | Text ignored by Lean, through the end of the line.                               |
| `#check expression`  | Ask Lean to display the expression's type.                                       |

Names such as `hP` are ordinary identifiers. The prefix `h` is a convention for a hypothesis or proof, with no special logical meaning. [4]

## 2. Proving one proposition with tactics

### 2.1 The proposition and its ordinary proof

Let `P`, `Q`, and `R` be propositions. We will prove that if `P` implies `Q` and `Q` implies `R`, then `P` implies `R`:

```text
(P → Q) → (Q → R) → P → R
```

The ordinary proof is short. Assume the two implications and assume `P`. The first implication gives `Q`; the second then gives `R`. Lean can express exactly this reasoning while recording the proof of every intermediate statement.

### 2.2 A tactic proof with a local intermediate fact

A **tactic** is an instruction that helps construct a proof term. The expression `by` starts a tactic block. During the proof, Lean displays a *local context* of available objects and hypotheses, together with a *goal* that remains to be proved. [8]

```lean
theorem implicationChain (P Q R : Prop) :
    (P → Q) → (Q → R) → P → R := by
  intro hPQ hQR hP
  have hQ : Q := by
    apply hPQ
    exact hP
  exact hQR hQ
```

**Step 1: introduce the assumptions.** The tactic `intro hPQ hQR hP` introduces a proof for each successive premise. The resulting proof state is:

```text
P Q R : Prop
hPQ : P → Q
hQR : Q → R
hP : P
⊢ R
```

Everything above `⊢` is available in the local context. The proposition after `⊢` is the current goal. We must construct a proof of `R` using these assumptions.

**Step 2: establish a local fact.** The line `have hQ : Q := by` starts a smaller proof whose goal is `Q`. We already have `hPQ : P → Q`. The tactic `apply hPQ` works backward from its conclusion: a proof of `P` would let `hPQ` produce the required proof of `Q`, so the local goal becomes `P`. The next line, `exact hP`, supplies that proof.

The smaller proof is now complete. Lean resumes the outer goal `R`, with the new local fact `hQ : Q` available. Indentation marks the boundary of this nested proof.

**Step 3: supply the final proof.** The term `hQR hQ` has type `R`, because `hQR : Q → R` and `hQ : Q`. The tactic `exact hQR hQ` supplies that term and closes the goal. [9]

These four tactics capture a useful basic workflow:

| Tactic  | Role in this proof                                                    |
| ------- | --------------------------------------------------------------------- |
| `intro` | Assume the premises of the implication being proved.                  |
| `have`  | Establish and name an intermediate fact in the local context.         |
| `apply` | Reduce the current goal to the premise needed by a known implication. |
| `exact` | Supply a proof of the current goal.                                   |

### 2.3 The connection back to functions

The same proposition has a direct proof using a function expression:

```lean
example (P Q R : Prop) :
    (P → Q) → (Q → R) → P → R :=
  fun hPQ hQR hP => hQR (hPQ hP)
```

The function receives the three assumed proofs. It first constructs `hPQ hP : Q`, then constructs `hQR (hPQ hP) : R`. This makes the roles of the arrows visible: `→` describes the proof's type, while `=>` introduces the body of the function that supplies the proof.

Tactics let us construct such a term through manageable local goals. Lean's kernel checks the completed term against the theorem's type. The guarantee concerns the precise formal statement and its assumptions; choosing a statement that accurately expresses the intended mathematics remains part of the author's work. [1]

## 3. Rewriting, simplifying, and unfolding

Keep the definitions of `addOne` and `zeroSequence` from Section 1 in your Lean file when trying the examples below. In VS Code, move the cursor through a proof to inspect the local context and the goals in the Lean Infoview. [8]

### 3.1 `rw` applies an equality you choose

Let `a` and `b` be natural numbers, with `h : a = b` and `hb : 0 < b`. To prove `0 < a`, replace `a` by `b` in the goal. The resulting goal is `0 < b`, which `hb` proves.

```lean
example (a b : Nat) (h : a = b) (hb : 0 < b) : 0 < a := by
  rw [h]
  exact hb
```

The default direction is left to right. Use `rw [← h]` to go from right to left, and add `at` followed by a hypothesis name to rewrite in that hypothesis. In the same theorem, this turns `hb : 0 < b` into `hb : 0 < a`, which now proves the goal.

```lean
example (a b : Nat) (h : a = b) (hb : 0 < b) : 0 < a := by
  rw [← h] at hb
  exact hb
```

The rule can be a library lemma too. For instance, `rw [Nat.add_zero]` removes `+ 0` from a natural-number expression. To turn `a + 0` into `b` using `h : a = b`, use `rw [h, Nat.add_zero]`. Lean applies the rules in the given order and tries `rfl` on the resulting goal. If Lean cannot find the pattern, check the starting side of the rule and the location being rewritten. [10]

### 3.2 `simp` applies a collection of rules

The simplifier repeatedly applies its registered rules and any extra rules you supply. `simp [addOne]` can unfold the definition of `addOne` from Section 1.3 and use the standard rule for adding zero. Use `simp only [addOne, Nat.add_zero]` to select the rewrite rules explicitly. The form `simp [...] at h` simplifies a hypothesis. [10]

When you already have a proof of the simplified statement, `simpa [...] using h` simplifies the goal and the type of `h`, then uses `h` to close the goal. Here `n` is a natural number and `h` proves `n + 1 = 4`. Unfolding `addOne` and removing the added zero puts the goal into that form.

```lean
example (n : Nat) (h : n + 1 = 4) : addOne n + 0 = 4 := by
  simpa only [addOne, Nat.add_zero] using h
```

### 3.3 `change` restates a goal

Let `n` be a natural number and let `f : Fin n → Nat` be a sequence of length `n`. Suppose `h` proves that `f i = 0` at each index `i`. To prove that `f` equals `zeroSequence n`, use `funext i` to reduce equality of the functions to equality of their values at an arbitrary input `i`. The goal is then `f i = zeroSequence n i`. By the definition of `zeroSequence`, the right-hand side reduces to `0`, so `change` lets us write the goal as `f i = 0`. [10]

```lean
example (n : Nat) (f : Fin n → Nat) (h : ∀ i : Fin n, f i = 0) :
    f = zeroSequence n := by
  funext i
  change f i = 0
  exact h i
```

`change` works when the two expressions are definitionally equal, meaning that Lean can identify them by computation and unfolding definitions. You can also expand a named definition directly with `unfold`. In the proof above, `unfold zeroSequence` after `funext i` also gives the goal `f i = 0`.

## 4. Unpacking hypotheses and building proofs

Let `P` and `Q` be predicates on the natural numbers, and let `h` be a proof that some natural number `n` satisfies both `P n` and `Q n`. We can prove that there is a number satisfying `Q` and `P` by using the same witness and reversing the order of the two proofs.

- `obtain ⟨n, hP, hQ⟩ := h` names the witness `n` and the two proofs `hP : P n` and `hQ : Q n`. The form `rcases h with ⟨n, hP, hQ⟩` unpacks the same hypothesis.
- `refine ⟨n, ?_⟩` supplies the witness. The placeholder `?_` asks Lean to create a goal for the remaining proof, `Q n ∧ P n`.
- On a conjunction, `constructor` creates one goal for each conjunct, in order. Each `·` starts a block for one goal. [10]

```lean
example (P Q : Nat → Prop) (h : ∃ n : Nat, P n ∧ Q n) :
    ∃ n : Nat, Q n ∧ P n := by
  obtain ⟨n, hP, hQ⟩ := h
  refine ⟨n, ?_⟩
  constructor
  · exact hQ
  · exact hP
```

To split a proof according to the truth of a proposition `p`, use `by_cases hp : p`. The two branches have `hp : p` and `hp : ¬ p`, respectively. For a natural number `n`, the following proof uses a case split on `n = 0`. In each branch, `simp [h]` uses the new hypothesis to choose the corresponding branch of the `if` expression. [10]

```lean
example (n : Nat) : (if n = 0 then 0 else n) = n := by
  by_cases h : n = 0
  · simp [h]
  · simp [h]
```

To split on the possible forms of an object, use `cases`. For example, `cases n` for a natural number gives a zero case and a successor case. [10]

## 5. Chaining steps and finding lemmas

Let `a`, `b`, and `c` be natural numbers with `hab : a = b` and `hbc : b ≤ c`. To show `a + 1 ≤ c + 1`, first rewrite `a` to `b`, then use the lemma that adding the same natural number on the right preserves the inequality.

```lean
example (a b c : Nat) (hab : a = b) (hbc : b ≤ c) :
    a + 1 ≤ c + 1 := by
  calc
    a + 1 = b + 1 := by rw [hab]
    _ ≤ c + 1 := Nat.add_le_add_right hbc 1
```

Each `calc` line has its own justification. On the second line, `_` stands for the preceding right-hand side, `b + 1`. Lean combines the equality and the inequality to obtain `a + 1 ≤ c + 1`. [10]

To inspect a candidate lemma, put `#check Nat.add_le_add_right` on its own line outside the proof. If you have a goal and still need a lemma, try `exact?` inside the proof. It searches for a proof using the current hypotheses and available lemmas and may suggest an `exact` line you can inspect and keep. [10]

In a project using Mathlib, put `import Mathlib` at the top of the file. The tactic `linarith` combines linear equalities and inequalities over types such as the rational numbers `ℚ`. Let `x` and `y` be rational numbers. If `h₁` bounds `x` above by `y + 2` and `h₂` bounds `y` above by `3`, then `linarith` can combine the two bounds to prove `x ≤ 5`. [11]

```lean
import Mathlib

example (x y : ℚ) (h₁ : x ≤ y + 2) (h₂ : y ≤ 3) : x ≤ 5 := by
  linarith
```

---

**Official documentation**

1. [Lean Language Reference: overview][1]
2. [The type system][2]
3. [Theorem Proving in Lean 4: propositions and proofs][3]
4. [Theorem Proving in Lean 4: dependent type theory and basic notation][4]
5. [Finite natural numbers (`Fin`)][5]
6. [Function types][6]
7. [Theorem Proving in Lean 4: quantifiers and equality][7]
8. [Tactic proofs and proof states][8]
9. [Theorem Proving in Lean 4: tactics][9]
10. [Lean Language Reference: tactic reference][10]
11. [Mathlib documentation: `linarith`][11]

[1]: https://lean-lang.org/doc/reference/latest/
[2]: https://lean-lang.org/doc/reference/latest/The-Type-System/
[3]: https://lean-lang.org/theorem_proving_in_lean4/Propositions-and-Proofs/
[4]: https://lean-lang.org/theorem_proving_in_lean4/Dependent-Type-Theory/
[5]: https://lean-lang.org/doc/reference/latest/Basic-Types/Finite-Natural-Numbers/
[6]: https://lean-lang.org/doc/reference/latest/The-Type-System/Functions/
[7]: https://lean-lang.org/theorem_proving_in_lean4/Quantifiers-and-Equality/
[8]: https://lean-lang.org/doc/reference/latest/Tactic-Proofs/
[9]: https://lean-lang.org/theorem_proving_in_lean4/Tactics/
[10]: https://lean-lang.org/doc/reference/latest/Tactic-Proofs/Tactic-Reference/
[11]: https://leanprover-community.github.io/mathlib4_docs/Mathlib/Tactic/Linarith/Frontend.html
