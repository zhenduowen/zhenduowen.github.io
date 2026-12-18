---
title: A brief introduction to Lean 4
description: Read types and proof terms, then prove that a list of natural numbers has sum zero exactly when every entry is zero.
date: 2026-12-03
author: Zhenduo
categories: [General, ]
tags: [General]
published: true
compress_html: false # Preserve indentation in Chirpy's highlighted code blocks.
published: false
---


Lean is a proof assistant built on dependent type theory. You express a mathematical statement as a type, then construct a proof that has that type. Lean's kernel checks the resulting proof. The connection between types, functions, and proofs explains both Lean's notation and its approach to theorem proving. [1]

We will use Lean to prove that **a list of natural numbers has sum zero if and only if every entry is zero**. First we need to learn how to read its statement. In the [formal proof](#complete-proof), we will use Lean's account of what remains to be proved to choose each next step.

To follow along, complete the setup for the Lean 4 extension in VS Code and open a file named `ZeroSum.lean`. The examples use Lean 4.33.1 with its standard library. In the editor, type `\to` followed by a space to enter `→`, or `\forall` followed by a space to enter `∀`. [Lean installation guide][11]

## 1. Reading Lean notation

### 1.1 Type

A **term** is a Lean expression representing something, such as a number, a function, or a proof. The notation `t : A` means that the term `t` has type `A`. Types are themselves expressions and also have types. [2]

| Lean notation | How to read it                                          |
| ------------- | ------------------------------------------------------- |
| `n : Nat`     | `n` is a natural number; `Nat` contains `0, 1, 2, ...`. |
| `Nat : Type`  | `Nat` is a type in the universe `Type`.                 |
| `X : Type`    | `X` is an arbitrary type in that universe.              |
| `P : Prop`    | `P` is a proposition.                                   |
| `hP : P`      | `hP` is a proof of the proposition `P`.                 |

The last two lines distinguish a **statement** from its **proof**. Declaring `P : Prop` introduces a proposition without asserting that it holds. A declaration `hP : P` supplies, or assumes, a proof of it. Lean treats each proposition as the type of its proofs: to prove `P`, construct a term of type `P`. This is called the *propositions-as-types* interpretation. [3]

`Prop` and `Type` are universes that classify types. Propositions belong to `Prop`, while familiar data types such as `Nat` belong to `Type`. Lean has a hierarchy of universes. The name `Type` abbreviates `Type 0`, and `Type u` denotes the universe at level `u`. We will see that notation in a library lemma.

### 1.2 Function type

For types `A` and `B`, the expression `A → B` is the type of functions that accept a term of type `A` and return a term of type `B`. Thus, given `f : A → B` and `a : A`, the application `f a` has type `B`. Function application uses spaces: Lean writes `f a` where ordinary mathematics often writes `f(a)`. [4]

The same rule applies to propositions:

| Function        | Input     | Result       |
| --------------- | --------- | ------------ |
| `f : Nat → Nat` | `n : Nat` | `f n : Nat`  |
| `hPQ : P → Q`   | `hP : P`  | `hPQ hP : Q` |

Here `P` and `Q` are propositions. Since their terms are proofs, **`hPQ` accepts a proof of `P` and returns a proof of `Q`**. That is precisely how implication is used: assuming `P`, we can establish `Q`. The expression `P → Q` is itself a proposition. [3]

The function takes `hP` as its input, not the proposition `P` itself. Both sides of `→` specify types; the actual inputs and outputs are terms of those types.

For example, suppose `n : Nat` and `X : Type`. The type `Fin n` consists of the natural numbers strictly below `n`, so `Fin 3` has the three indices `0, 1, 2`. A function `f : Fin n → X` assigns an element `f i : X` to each index `i : Fin n`. It therefore represents a sequence of length `n` with entries in `X`. The arrow has exactly the same function-type meaning here. [5]

### 1.3 Function types and function bodies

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

### 1.4 Dependent type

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
  fun n => Eq.refl n
```

For each `n`, reflexivity supplies the proof `Eq.refl n : n = n`. Read `Eq.refl` as a *qualified name*. The prefix `Eq` identifies the namespace that groups declarations about equality, and `refl` names reflexivity within it. Applying `selfEquality` to `3` gives `selfEquality 3 : 3 = 3`. Applying it to `5` gives a proof of `5 = 5`. The proof's type depends on the number supplied. Universal quantification is therefore represented by a dependent function type. [7]

Keep a predicate and a proof of a universal statement distinct. A predicate `Property : Nat → Prop` assigns a proposition `Property n` to each number. A proof `allHold : ∀ n : Nat, Property n` supplies a **proof** of that proposition for each number. Defining the predicate alone establishes none of those propositions.

### 1.5 Reading a simple theorem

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

### 1.6 Lists, membership, and bounded quantifiers

A term `xs : List Nat` is a finite list of natural numbers. The two ways to build a list are `[]`, the empty list, and `a :: xs`, the list with first entry `a` (its *head*) followed by `xs` (its *tail*). Lean calls these constructors `List.nil` and `List.cons`. For example, `[0, 2, 0]` abbreviates `0 :: (2 :: (0 :: []))`. The notation `xs.sum` means `List.sum xs`. Use `#eval` to compute a value and place the cursor on the command to see the result, here `2`, in the Infoview. [12]

```lean
#eval [0, 2, 0].sum
```

For a natural number `x`, the proposition `x ∈ xs` says that `x` occurs in the list. In particular, `x ∈ a :: xs` reads as `x ∈ (a :: xs)`. The notation `∀ x ∈ xs, x = 0` abbreviates `∀ (x : Nat), x ∈ xs → x = 0`. We can give this property a name. Type `\in` and a space to enter `∈`.

```lean
def AllZero (xs : List Nat) : Prop :=
  ∀ x ∈ xs, x = 0

#check AllZero
```

The type of `AllZero` is `List Nat → Prop`. A proof `h : AllZero xs` takes two arguments. Given a number `x` and a proof `hx : x ∈ xs`, the application `h x hx` proves `x = 0`.

### 1.7 Reading “and,” “or,” and “if and only if”

Let `P` and `Q` be propositions. Each of the following connectives tells us what we can do with a proof. [3]

- **Conjunction.** `P ∧ Q` means “`P` and `Q`.” Given `hP : P` and `hQ : Q`, the pair `⟨hP, hQ⟩` proves `P ∧ Q`. A proof of the conjunction can in turn be unpacked into those two components.
- **Disjunction.** `P ∨ Q` means “`P` or `Q`.” A proof supplies one of the alternatives. To deduce a conclusion from it, show how to reach that conclusion in each case.
- **Equivalence.** `P ↔ Q` means “`P` if and only if `Q`.” Given `e : P ↔ Q`, the expression `e.mp` has type `P → Q` and `e.mpr` has type `Q → P`. Thus `e.mp hP` proves `Q` from `hP : P`.

For example, `List.mem_cons` says `x ∈ (a :: xs) ↔ (x = a ∨ x ∈ xs)`. Given `hx : x ∈ a :: xs`, read `List.mem_cons.mp hx` in two pieces. `List.mem_cons` is the name of a lemma in the `List` namespace. Appending `.mp` selects the forward direction of its equivalence, which takes `hx` to a proof that `x` equals the head or belongs to the tail.

In VS Code, enter `∧`, `∨`, and `↔` with `\and`, `\or`, and `\iff`. Use `\langle` and `\rangle` for `⟨` and `⟩`. Follow each abbreviation with a space. [Lean editor abbreviations][14]

### 1.8 Reading the type of a library lemma

The dot in `List.sum_cons` is part of a qualified name. The underscore joins words in that name. To see which arguments the lemma takes and what it proves, ask Lean for its type.

```lean
#check List.sum_cons
```

Read the conclusion first. For a head `a` and a tail `l`, the equality `(a :: l).sum = a + l.sum` says how to evaluate the sum of a nonempty list. The parameters preceding that equality explain why the rule works for lists of several element types.

- In `List.sum_cons.{u}` and `{α : Type u}`, the Greek letter `α` names the element type, and `u` is its universe level. For a list of natural numbers Lean infers `α` to be `Nat`.
- The square brackets in `[Add α] [Zero α]` mark *instance arguments*. Lean looks up the addition and zero operations for `α`. For `Nat` it finds the usual ones.
- The braces in `{a : α} {l : List α}` mark *implicit arguments*. Here Lean can infer the head and tail by matching the lemma against a sum. A parameter in parentheses, such as `(xs : List Nat)` in our definition, is *explicit*.

The proof also uses `Nat.add_eq_zero_iff`, a lemma in the `Nat` namespace. Its conclusion `n + m = 0 ↔ n = 0 ∧ m = 0` groups as `(n + m = 0) ↔ ((n = 0) ∧ (m = 0))` for natural numbers `n` and `m`. Reading the outer connective first tells us that the lemma lets us pass in either direction between a zero sum and two equalities.

### 1.9 Reading a proof block and its goals

Suppose we have `e : P ↔ Q` and `hP : P`. To prove `P ∧ Q` we can supply the pair `⟨hP, e.mp hP⟩`. Here is the same construction written a line at a time. The keyword `by` starts a block of instructions called *tactics*. Indentation shows which lines belong to the block.

```lean
example (P Q : Prop) (e : P ↔ Q) (hP : P) : P ∧ Q := by
  refine ⟨hP, ?_⟩
  · exact e.mp hP
```

The first line inside the block supplies `hP` as the first component and leaves a *hole* `?_` for the second. Put the cursor at the end of that line. The Infoview lists `P`, `Q`, `e`, and `hP` in the local context, followed by `⊢ Q`. The symbol `⊢` marks the proposition still to prove, called the *goal*. A bullet `·` (type `\cdot` and a space) focuses its line and any indented continuation on one goal. Here `e.mp hP` fills the hole. [8]

Four more conventions let us read the longer proof. [10]

- **Cases.** After `induction xs with`, each `|` starts a branch and `=>` introduces its body. In `| nil =>` the list is empty. In `| cons a xs ih =>` we name the head, the tail, and the induction hypothesis for that tail. The Infoview label `case cons` identifies this branch. In `rcases List.mem_cons.mp hx with hxa | hxs`, the bar separates the two alternatives in the membership lemma. The names `hxa` and `hxs` belong to the head and tail cases respectively.
- **Angle and square brackets.** With a conjunction, `refine ⟨ha, ?_⟩` builds a pair from a first proof `ha` and a hole. In `obtain ⟨ha, hs⟩ := h` the same brackets form a pattern that names the two components of an existing proof `h`. After a tactic, square brackets can enclose instructions for rewriting. In `simp [AllZero]` we ask to unfold `AllZero`. In `rw [List.sum_cons, Nat.add_eq_zero_iff]` the comma separates two rules to apply in order.
- **Equality chains.** Suppose `hxa : x = a` and `ha : a = 0`. In a `calc` block, each line gives an equality and its justification after `:=`. If the first line reads `x = a := hxa`, then `_ = 0 := ha` continues from `a`. The underscore stands for the preceding right-hand side, so the chain proves `x = 0`.
- **Question marks.** The standalone `?_` in a proof term leaves a goal to fill. In `exact?`, the question mark is part of the tactic's name. It asks Lean to search for a term that fills the current goal.

## 2. When does a list have sum zero?

For a list `xs : List Nat`, our claim is `xs.sum = 0 ↔ AllZero xs`. The forward implication says that if the sum is zero, every entry is zero. The reverse implication says that if every entry is zero, their sum is zero. The natural-number assumption matters in the forward direction. For integers, the list `[-1, 1]` has sum zero even though both entries are nonzero.

### 2.1 Ordinary proof

Induct on the list. The empty list has sum zero, and every entry is zero because it has no entries. For the induction step, assume the equivalence already holds for the tail `xs`. The sum of `a :: xs` is `a + xs.sum`.

- **From the sum to the entries.** If `a + xs.sum = 0`, both summands are zero because they are natural numbers. The head is therefore zero. By the forward direction of the induction hypothesis, every entry of the tail is also zero. Together these account for every entry of `a :: xs`.
- **From the entries to the sum.** If every entry of `a :: xs` is zero, the head is zero. Each entry of the tail also belongs to the whole list, so every entry of the tail is zero. By the reverse direction of the induction hypothesis, `xs.sum = 0`. Adding the head gives zero.

## 3. The formal proof, step by step
{: #complete-proof}

For a list `xs : List Nat`, our claim is `xs.sum = 0 ↔ AllZero xs`. The symbol `↔` means “if and only if” (type `\iff` and a space). Here is the entire proof in a form you can paste into a fresh Lean file. The numbered comments mark the steps we will work through below. In VS Code, move the cursor to the end of a tactic line to see the resulting proof state in the Infoview. [8]

```lean
def AllZero (xs : List Nat) : Prop :=
  ∀ x ∈ xs, x = 0

theorem sum_eq_zero_iff_all_zero (xs : List Nat) :
    xs.sum = 0 ↔ AllZero xs := by
  -- 1. Induct on the list.
  induction xs with
  -- 2. Prove the equivalence for the empty list.
  | nil => simp [AllZero]
  | cons a xs ih =>
    -- 3. Rewrite the sum, then prove the two directions.
    rw [List.sum_cons, Nat.add_eq_zero_iff]
    constructor
    -- 4. Assume the head and the tail sum are zero.
    · intro h
      obtain ⟨ha, hs⟩ := h
      -- 5. Fix an arbitrary entry of the list.
      change ∀ x ∈ a :: xs, x = 0
      intro x hx
      -- 6. Split into the head and tail membership cases.
      rcases List.mem_cons.mp hx with hxa | hxs
      -- 7. Prove the entry is zero in each case.
      · calc
          x = a := hxa
          _ = 0 := ha
      · exact ih.mp hs x hxs
    -- 8. For the converse, prove the head is zero.
    · intro hall
      have ha : a = 0 := hall a List.mem_cons_self
      refine ⟨ha, ?_⟩
      -- 9. Reduce the tail sum to a membership goal.
      apply ih.mpr
      intro x hx
      apply hall x
      -- 10. A tail entry belongs to the whole list.
      exact List.mem_cons_of_mem a hx
```

### 3.1 Start the proof with `by` and `induction`

We need to prove the equivalence for an arbitrary list `xs`. Its sum depends on how the list was built, and in the nonempty case our ordinary proof used the result for its tail. To express that argument, `by` opens a block in which we construct a proof term using instructions called *tactics*. The `induction` tactic gives us one goal for each way of building a list, together with the induction hypothesis for the tail in the nonempty case. We tell it which list to use. [9]

```lean
theorem sum_eq_zero_iff_all_zero (xs : List Nat) :
    xs.sum = 0 ↔ AllZero xs := by
  induction xs with
```

Lean names the cases `nil` for `[]` and `cons` for a head followed by a tail. We write the proof for each case after its name.

### 3.2 Close the empty case with `simp`

For `[]` we need to prove `[].sum = 0 ↔ AllZero []`. The empty sum is zero. On the right, unfolding `AllZero` asks us to show that every member of the empty list is zero. No number belongs to `[]`, so this holds for every number. Lean's `simp` tactic performs these reductions using its collection of simplification rules. We add `[AllZero]` to tell it to unfold our definition too.

```lean
  | nil => simp [AllZero]
  | cons a xs ih =>
```

The first line closes the empty case. On the second line we name the head `a`, the tail `xs`, and the induction hypothesis `ih`. The Infoview now shows

```text
case cons
a : Nat
xs : List Nat
ih : xs.sum = 0 ↔ AllZero xs
⊢ (a :: xs).sum = 0 ↔ AllZero (a :: xs)
```

The lines under `case cons` list the objects and hypotheses in scope. The proposition to the right of `⊢` is the goal. Compare the last two lines. We may use `ih` for the tail `xs`, and we must prove the equivalence for the longer list `a :: xs`.

### 3.3 Rewrite the sum with `rw` and split the equivalence with `constructor`

We need to connect the sum of `a :: xs` to the sum of `xs` before we can use `ih`. Two library lemmas give us the arithmetic from the ordinary proof. To inspect them, put these commands outside the theorem.

```lean
#check List.sum_cons
#check Nat.add_eq_zero_iff
```

The first lemma gives `(a :: xs).sum = a + xs.sum`. The second says that for natural numbers `n` and `m`, `n + m = 0 ↔ n = 0 ∧ m = 0`, where `∧` means “and.” Lean's `rw` tactic rewrites a goal with the rules we supply, in order. The first rewrite exposes the addition that the second rule needs.

```lean
    rw [List.sum_cons, Nat.add_eq_zero_iff]
```

```text
⊢ a = 0 ∧ xs.sum = 0 ↔ AllZero (a :: xs)
```

The outer connective is `↔`. A proof requires two functions, one in each direction. Lean's `constructor` tactic opens a goal for each part required to build a proof of the current proposition. For an equivalence, its first goal is the forward implication and its second is the converse. [10]

```lean
    constructor
```

### 3.4 Assume and unpack the conjunction with `intro` and `obtain`

Our first goal is `(a = 0 ∧ xs.sum = 0) → AllZero (a :: xs)`. To prove an implication, we may assume its premise. Lean's `intro` tactic moves the premise into the local context and gives it a name. Here that premise contains two facts joined by `∧`. The `obtain` tactic lets us unpack the proof and name each fact separately.

```lean
    · intro h
      obtain ⟨ha, hs⟩ := h
```

The bullet `·` focuses the indented lines on the first goal from `constructor`. After `intro h` we have `h : a = 0 ∧ xs.sum = 0`. After `obtain` we can use `ha : a = 0` for the head and `hs : xs.sum = 0` for the tail. To enter the angle brackets, type `\langle` and `\rangle` followed by spaces.

### 3.5 Fix an arbitrary entry with `change` and `intro`

We now need to prove `AllZero (a :: xs)`. By definition, this means that any number belonging to `a :: xs` is zero. Lean's `change` tactic lets us restate a goal when Lean can identify the two forms by computation. Unfolding `AllZero` gives exactly the following restatement. Once the quantifier and the membership premise are visible, we can introduce both.

```lean
      change ∀ x ∈ a :: xs, x = 0
      intro x hx
```

Here `intro` first fixes an arbitrary natural number `x`, then assumes `hx : x ∈ a :: xs`. Our goal is `x = 0`.

### 3.6 Split membership into two cases with `rcases`

To show `x = 0`, we need to know what `hx` tells us about `x`. The lemma `List.mem_cons` gives the equivalence `x ∈ a :: xs ↔ x = a ∨ x ∈ xs`, where `∨` means “or.” For a proof `e` of an equivalence `P ↔ Q`, `e.mp` takes a proof of `P` to a proof of `Q`. Thus `List.mem_cons.mp hx` proves the disjunction. Lean's `rcases` tactic lets us reason separately from each alternative.

```lean
      rcases List.mem_cons.mp hx with hxa | hxs
```

The vertical bar separates the two cases. In the first we have `hxa : x = a`. In the second we have `hxs : x ∈ xs`. Both ask us to prove `x = 0`.

### 3.7 Close the head and tail cases with `calc` and `exact`

In the head case we know `x = a` and `a = 0`. Lean's `calc` syntax lets us chain these equalities, giving a justification after each `:=`.

```lean
      · calc
          x = a := hxa
          _ = 0 := ha
```

The underscore on the second line stands for the preceding right-hand side, `a`. Transitivity gives the required equality `x = 0`.

In the tail case we have `hs : xs.sum = 0` and `hxs : x ∈ xs`. By the forward direction of the induction hypothesis, `ih.mp hs` proves `AllZero xs`. Applying this proof to `x` and `hxs` gives a term of type `x = 0`. When we have a term of the goal's type, the `exact` tactic supplies it and closes the goal.

```lean
      · exact ih.mp hs x hxs
```

Both membership cases are complete. We have proved the forward implication for `a :: xs`.

### 3.8 Build the converse with `have` and `refine`

We now need to prove `AllZero (a :: xs) → (a = 0 ∧ xs.sum = 0)`. As before, `intro` lets us assume the premise. Call it `hall`. For the first conjunct we need `a = 0`. Since `List.mem_cons_self` proves that the head belongs to its own list, `hall a List.mem_cons_self` supplies exactly that equality. Lean's `have` tactic lets us name this local fact. Then `refine` lets us build the conjunction using the part we know and leave a goal for the other part.

```lean
    · intro hall
      have ha : a = 0 := hall a List.mem_cons_self
      refine ⟨ha, ?_⟩
```

Here `hall a` expects a proof of `a ∈ a :: xs`, so Lean infers the head and tail arguments of `List.mem_cons_self`. In the pair `⟨ha, ?_⟩`, `ha` proves the first conjunct. The hole `?_` leaves us with the second.

```text
⊢ xs.sum = 0
```

### 3.9 Work backward from the tail sum with `apply`

We need `xs.sum = 0`. Try `exact ih` at this point in the editor. Lean reports a type mismatch because `ih` proves the equivalence `xs.sum = 0 ↔ AllZero xs`. Its reverse direction, `ih.mpr : AllZero xs → xs.sum = 0`, has the conclusion we need. Lean's `apply` tactic matches that conclusion to our goal and asks us to prove the premise. Replace the trial line with

```lean
      apply ih.mpr
```

Now our goal is `AllZero xs`. Fix an arbitrary entry `x` of the tail, with membership proof `hx`. To prove `x = 0` we can again work backward, this time using `hall x`. It gives `x = 0` if we can show that `x` belongs to the whole list.

```lean
      intro x hx
      apply hall x
```

The relevant lines of the resulting proof state are

```text
x : Nat
hx : x ∈ xs
⊢ x ∈ a :: xs
```

### 3.10 Find the membership lemma with `exact?` and finish with `exact`

It remains to show that an entry of the tail belongs to the whole list. We have the tail membership proof `hx` and need a lemma that carries it across the addition of the head `a`. When we know the goal but do not know the lemma's name, `exact?` searches for a term that closes the goal. Try it as the final line. On Lean 4.33.1 it suggests

```lean
      exact List.mem_cons_of_mem a hx
```

To read the lemma on its own, enter `#check List.mem_cons_of_mem` outside the theorem. Its first explicit argument is the new head, and its second is the proof of membership in the tail. With the suggested line in place, Lean has closed the last goal of the converse and the induction is complete.

## 4. Recognizing the library theorem

Lean's library also contains this theorem. To recognize it under its library name, compare the conclusion printed by `#check` with the definition of `AllZero`.

```lean
#check List.sum_eq_zero_iff_forall_eq_nat

example (xs : List Nat) : xs.sum = 0 ↔ AllZero xs :=
  List.sum_eq_zero_iff_forall_eq_nat
```

The library states the right-hand side as `∀ (x : Nat), x ∈ xs → x = 0`. Unfolding `AllZero xs` gives that same proposition, so Lean accepts the library theorem directly as a proof term. This is the same check Lean performed for `hPQ hP` in Section 1.5, now for a theorem whose proof we can also build ourselves.

For further reading, the tactic reference covers `funext` for proving equality of functions by comparing their values at each input. Mathlib's `linarith` handles proofs that combine linear equalities and inequalities. [Lean tactic reference][10] · [Mathlib documentation for `linarith`][13]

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
11. [Installing Lean][11]
12. [Linked lists][12]
13. [Mathlib documentation for `linarith`][13]
14. [Unicode input abbreviations in the Lean VS Code extension][14]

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
[11]: https://lean-lang.org/install/
[12]: https://lean-lang.org/doc/reference/latest/Basic-Types/Linked-Lists/
[13]: https://leanprover-community.github.io/mathlib4_docs/Mathlib/Tactic/Linarith/Frontend.html
[14]: https://github.com/leanprover/vscode-lean4/blob/master/lean4-unicode-input/src/abbreviations.json
