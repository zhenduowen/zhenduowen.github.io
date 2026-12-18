---
title: DeepInfer
description: An introduction to the DeepInfer framework. Reading and learning the framework, assisted by GPT 6.2 Astra Ultra.
date: 2026-12-02
author: Zhenduo
categories: [Deep Learning, AI Infrastructure]
tags: [Deepseek, Inference, AI Infra]
mermaid: true
published: false
---

# DeepInfer: Framework Architecture and an Inference Walkthrough

**Repository:** [deepseek-ai/DeepInfer](https://github.com/deepseek-ai/DeepInfer)  
**Source snapshot:** [68f0edbe7f273b2465303b014a5b763b0d3643df][revision], reviewed on 2 December 2026.

This document consolidates our discussion into two sections. Section 1 introduces the framework and its principal design choices. Section 2 follows an illustrative request about why ice floats through the execution path.

The implementation descriptions are based on the repository and its deployment documentation. The tokens, expert placements, and acceptance outcomes in the walkthrough are illustrative; the model was not executed to obtain them. Mermaid diagrams describe logical components and data dependencies, which may be combined into fewer kernels or overlapped at runtime.

## 1. The DeepInfer framework

### 1.1 Purpose and release scope

DeepInfer is DeepSeek's inference framework for executing its models efficiently across accelerators. The reviewed release advertises support for **DeepSeek-V4.1-Flash** and provides an offline interface together with the core engine. Its responsibilities include admitting requests, scheduling batches, managing attention state, running distributed model computation, sampling output tokens, and tracking completion. [Sources: README][readme]; [engine implementation][engine].

The main design principle is to organize execution around the different bottlenecks within inference. Prompt processing supplies many known token positions; generation repeatedly advances an evolving sequence; mixture-of-experts layers require routing and communication; and CPU bookkeeping must be coordinated with accelerator computation.

It is useful to distinguish the public engine from the larger production service described by DeepSeek:

| Component                                               | Role                                                                      | Scope of the reviewed release            |
| ------------------------------------------------------- | ------------------------------------------------------------------------- | ---------------------------------------- |
| Offline interface                                       | Accept prompt strings or token IDs and return generated results           | Included through `LLM.generate()`        |
| Engine and scheduler                                    | Admit requests, select work, track sequence state, and coordinate workers | Included                                 |
| Model, sampler, and optimized kernels                   | Execute neural-network computation and choose output tokens               | Included                                 |
| Local KV/state cache                                    | Allocate and manage intermediate attention state on the inference workers | Included                                 |
| Expert-parallel load balancing                          | Replicate and place expert copies according to observed load              | Included                                 |
| Production prefix-cache service                         | Persist, locate, fetch, and reuse state across service instances          | Not fully released as a complete service |
| Separate vision, prefill, and decode services           | Route requests and transfer state between independently deployed stages   | Requires surrounding infrastructure      |
| Global request routing and data-parallel load balancing | Assign requests among service instances and ranks                         | Requires surrounding infrastructure      |

The engine documentation explicitly identifies `LLM` as the offline wrapper and states that an online-serving wrapper is not included. The complete production cache service is not publicly released, while local cache handling is implemented in `cache_engine.py`. [Sources: engine][engine]; [local cache][cache]; [README][readme].

### 1.2 The executable engine loop

The public entry point is `LLM.generate()`. It registers requests, repeatedly advances the engine, collects results, drains final in-flight outputs, and decodes token IDs when requested.

`LLMEngine` connects this interface to a native scheduler and worker execution. Within the workers, main-model execution and sampling are separate stages. During decoding, sampling is followed by draft generation when speculation is enabled. Prefill sampling returns before invoking the drafter. [Sources: entry point][entry]; [worker][worker]; [sampler][sampler].

```mermaid
---
config:
  flowchart: {rankSpacing: 20, nodeSpacing: 25, padding: 7}
---
flowchart TD
    Input["Prompt text or token IDs"] --> Entry

    subgraph Public["Released offline inference path"]
        Entry["LLM.generate"] --> Schedule["CPU engine and scheduler"]
        Schedule --> Worker["Worker orchestration"]
        Worker --> Main["Main-model forward"]
        Main --> Sample["Sampling and decode drafting"]
        Sample --> Post["CPU post-processing"]
        Post -->|"Continue"| Schedule
        Post -->|"Finished"| Result["Collect tokens and decode text"]
        Cache["Local KV and state cache"] <--> Main
        Cache <--> Sample
    end

    Result --> Output["Returned completion"]
```
{: .mermaid-compact }

*Figure 1. Logical execution flow inside the released engine. The loop advances inference; it does not imply that the entire prompt is recomputed on each iteration. CPU and accelerator stages can overlap, as discussed in Section 1.8.*

The wrapper accepts an already-formed prompt string or token IDs. If the application starts from chat messages, conversation formatting happens before this interface. The wrapper's string path calls the tokenizer directly; it does not automatically construct a chat template from a message dictionary. [Source: entry point][entry].

### 1.3 Prefill, decode, and the production architecture

Inference has two principal computational stages.

**Prefill** processes the known prompt and constructs the attention state needed for generation. Because the prompt tokens are already available, their positions can participate in large matrix operations. Causal masking still controls which context each position may use, and successive model layers remain dependent on one another.

**Decode** repeatedly extends the output. In ordinary autoregressive generation, each request advances one token per model pass. Cached attention state avoids recomputing the already-processed prefix. Speculation can allow a pass to advance several output tokens.

These stages benefit from different execution configurations. Prefill often has substantial arithmetic work already available. Decode must efficiently combine repeated smaller computations, weight access, attention-state access, communication, and sampling.

DeepSeek documents a production architecture with separate vision encoding, prefill, decode, and cache-storage resources:

```mermaid
---
config:
  flowchart: {rankSpacing: 20, nodeSpacing: 25, padding: 7}
---
flowchart TD
    Request["Incoming request"] -->|"Text"| Prefill["Prefill engines"]
    Request -->|"Images"| Vision["Vision encoder"]
    Vision -->|"Embeddings"| Prefill
    Storage["Shared KV-cache storage"] -->|"Reusable prefix state"| Prefill
    Prefill -->|"Prepared attention state"| Decode["Decode engines"]
    Decode --> Output["Generated tokens"]
    Prefill -->|"Save reusable state"| Storage
    Decode -->|"Save reusable state"| Storage
```
{: .mermaid-compact }

*Figure 2. A schematic of the documented production deployment. Persistent storage, global routing, and complete stage disaggregation require infrastructure around the public engine. This figure describes a deployment arrangement, whereas Figure 1 describes the executable offline path.* [Source: deployment Q&A][deployment].

Separating the stages permits independent resource allocation. For example, more prefill capacity can improve prompt-processing latency without requiring the same change to the decode fleet. The runtime still has to transfer the necessary state correctly between stages.

### 1.4 Attention data parallelism and expert parallelism

DeepSeek's mixture-of-experts, or **MoE**, layers contain multiple expert networks. A learned gate chooses a subset of experts for each token representation.

Attention and expert computation have different natural partitions:

- **Data parallelism (DP) for attention:** different ranks handle different requests, with request-local attention computation and state.
- **Expert parallelism (EP):** expert weights are distributed across ranks. Tokens are dispatched to the owners of their selected experts, and the resulting contributions are combined.

A DP64/EP64 configuration therefore consists of 64 request-processing ranks cooperating through distributed expert layers. The expert computation for one request can involve several devices even when that request's attention remains local. [Sources: process groups][parallel]; [MoE implementation][moe].

The following diagram follows one token in an illustrative four-device group with context parallelism disabled:

```mermaid
---
config:
  flowchart: {rankSpacing: 20, nodeSpacing: 25, padding: 7}
---
flowchart TD
    Token["Request A token vector on GPU 0"] --> Attention["Attention on GPU 0"]
    Cache["Request A cache on GPU 0"] <--> Attention
    Attention --> Gate["Expert routing on GPU 0"]
    Attention --> Shared["Shared expert on GPU 0"]

    Gate -->|"Selected vector"| Expert1["Expert copy on GPU 1"]
    Gate -->|"Selected vector"| Expert3["Expert copy on GPU 3"]

    Expert1 -->|"Expert result"| Combine["Combine results on GPU 0"]
    Expert3 -->|"Expert result"| Combine
    Shared --> Combine

    Combine --> Next["Next layer on GPU 0"]
```
{: .mermaid-compact }

*Figure 3. Token-vector movement between attention and experts. Two remote destinations are shown from the selected expert set; other selected experts are omitted. Different tokens and layers can select different experts. The conceptual dispatch, computation, and combination stages may be fused by the runtime.*

GPU 1 and GPU 3 can batch this token with tokens from other requests routed to the same experts. The request's attention cache remains associated with its attention rank; routing an expert computation does not require transporting the entire cached history to each selected expert. [Source: MoE implementation][moe].

The deployment guidance chooses different group sizes for the two stages:

| Stage   | Documented production recommendation                        |
| ------- | ----------------------------------------------------------- |
| Prefill | EP2–8 / DP2–8, using the smallest group that memory permits |
| Decode  | EP64–128 / DP64–128, using a wide expert-parallel group     |

These are production recommendations rather than universal minimum hardware requirements. The repository also implements **context parallelism (CP)**, which distributes positions of a sequence across devices, although the documented production configuration currently chooses DP instead. [Source: deployment Q&A][deployment].

The tradeoff is that wider groups can improve expert batching and distribute weight traffic, while also increasing communication and coordination. The appropriate configuration depends on the workload and interconnect.

### 1.5 Expert-parallel load balancing

Expert routing is uneven. Some experts receive substantially more work than others, and a synchronized distributed layer must wait for its busiest rank.

DeepInfer's **expert-parallel load balancer (EPLB)** distinguishes logical experts from their physical copies. The model selects logical experts. The runtime can replicate frequently used experts and alter the placement of physical copies based on recent routing statistics.

The placement policy considers historical load at individual steps. Its objective accounts for the busiest rank at each step, rather than balancing only long-run totals. Two experts can have similar total traffic but become busy together; placing them on one device can create a persistent bottleneck. [Source: EPLB policy][eplb].

This means expert placement can evolve as traffic changes. The device destinations in Figure 3 are an illustration of one placement, not fixed identities for the lifetime of the service.

### 1.6 DSpark and confidence-scheduled verification

Speculative decoding uses a cheaper draft computation to propose several future tokens. The main model verifies a selected prefix of those proposals in one pass. When several proposals survive, that pass advances the request by several tokens.

DeepInfer's DSpark implementation appears under the class name `DFlash`. It uses features collected from selected main-model layers, performs a draft block computation, and samples proposed tokens. A learned `ConfidenceHead` estimates acceptance probabilities. The reviewed default maximum draft length is five. [Sources: DFlash][dflash]; [README][readme].

The following diagram describes the steady-state decode loop after drafting has been initialized:

```mermaid
---
config:
  flowchart: {rankSpacing: 20, nodeSpacing: 25, padding: 7}
---
flowchart TD
    Prefix["Confirmed prefix and cached state"] --> Draft["Generate draft tokens and confidences"]
    Draft --> Budget["Choose a verification prefix"]
    Budget --> Target["Run the main model on selected positions"]
    Target --> Reject{"Any selected draft rejected?"}

    Reject -->|"Yes"| Correct["Commit accepted prefix and correction"]
    Reject -->|"No"| Accept["Commit all selected drafts and a fresh token"]

    Correct --> Stop{"EOS or output limit reached?"}
    Accept --> Stop
    Stop -->|"Yes"| Done["Finish request"]
    Stop -->|"No"| Draft
```
{: .mermaid-compact }

*Figure 4. Speculative verification and continuation. The draft computation and main-model computation are logical stages within the worker runtime; this diagram does not imply separate fleets of drafter GPUs. EOS means end of sequence.*

#### Why verification length is variable

Later draft positions can be less useful because they contribute output only when the preceding proposals survive. Verifying every available draft can therefore spend computation on positions that will be discarded.

For one request, let $c_i$ be an estimate of the probability that draft position $i$ passes verification, conditional on all preceding drafts passing. The estimated probability that the first $j$ drafts survive is

$$
\prod_{i=1}^{j} c_i.
$$

If $m$ draft positions are verified, the estimated number of useful output tokens is

$$
1+\sum_{j=1}^{m}\prod_{i=1}^{j}c_i.
$$

The initial $1$ represents the ordinary target-model progress in the speculative step. This expression describes progress before an EOS token or output-length limit truncates the result.

For example, conditional confidence estimates $0.9, 0.8, 0.4$ give prefix-survival estimates $0.9, 0.72, 0.288$. The third position has substantially less expected benefit than the first.

The scheduler combines estimated output benefit with measured or estimated execution cost. Its guiding objective is

$$
\frac{\text{estimated useful output tokens}}
     {\text{estimated execution time}}.
$$

The implementation evaluates supported execution-size choices using a hardware performance curve and runtime timing estimates. Allocation among requests favors useful draft prefixes, with coordination across ranks. [Sources: verification-budget scheduler][mtp]; [device-side allocation][mtp-gpu].

#### Scheduling and acceptance are different decisions

Confidence determines how much work is worth verifying. The actual acceptance decision uses target and draft probabilities through rejection sampling.

An inaccurate confidence estimate can reduce efficiency without itself authorizing acceptance of a proposal. The rejection-sampling implementation is designed to preserve the target sampling distribution under its explicit fixed-point probability representation. This is a distributional property; it does not promise the same token stream as another sampling configuration with a nominally identical seed. [Source: sampling implementation][random].

### 1.7 KV state, cache reuse, and bounded replay

The **KV cache** stores intermediate key/value representations used by attention. It should be distinguished from both the learned model weights and the generated answer text.

Ordinary prefix reuse avoids recomputing compatible intermediate state for an already-processed token prefix. DeepInfer's local cache code handles model-specific block, shared, and sliding-window state. The broader persistent cache service belongs to the surrounding production architecture. [Sources: local cache][cache]; [deployment Q&A][deployment].

**Sliding-window attention (SWA)** uses a bounded recent context range. However, reconstructing the recent state of a multilayer network exactly can require a longer history: an early replayed position depends on earlier representations, which themselves have dependencies through preceding layers.

DeepInfer's bounded-replay optimization uses the model's producer/consumer organization. Later consumer layers can derive compressed attention information from shared representations. The implementation preserves the full representations needed to construct the relevant compressed KV state while compacting the token rows processed by later computation. [Sources: producer/consumer compaction][yoco]; [attention implementation][attn].

Let $s$ be the start position of a replayed suffix, $i$ the current query position, $w$ the attention-window length, and $j$ a key position. The replayed local attention is restricted to

$$
\max\{s,\ i-w+1\}\leq j\leq i.
$$

The additional boundary $s$ removes some dependencies that would have existed in a full reconstruction. **Bounded SWA replay is therefore approximate.**

The documented base window is 128 tokens. The recommended retained suffix is 140 tokens, including margin for backtracking; the implementation checks that the retained suffix covers the window plus the maximum backtracking allowance. Reconstruction work can be bounded independently of total prompt length for a fixed model and window, while the complete prompt-processing workload still depends on prompt length. [Sources: replay metadata][replay]; [README][readme].

The repository's `mask`/`compact` equivalence checks compare two implementations of the same truncated computation. Their agreement should not be interpreted as proof that truncated replay equals untruncated inference. [Source: replay verification notes][yoco-tests].

### 1.8 Asynchronous scheduling and specialized execution

CPU scheduling, output processing, and accelerator computation would create idle periods if they were performed strictly one after another.

DeepInfer overlaps them. The worker launches the current main-model forward pass, processes the previous step's output, and then launches current sampling and drafting. Current output processing is deferred until the next step. [Source: worker execution][worker].

| Current accelerator work             | CPU work that can overlap it          |
| ------------------------------------ | ------------------------------------- |
| Sampling and drafting for step $n$   | Preparing the schedule for step $n+1$ |
| Main-model forward for step $n+1$    | Processing the outputs of step $n$    |
| Sampling and drafting for step $n+1$ | Preparing subsequent work             |

Here $n$ denotes an inference-step index. The next forward pass still depends on the preceding sampling results. Device-side input correction uses sampled tokens, acceptance counts, and remapping information directly, allowing the CPU to observe and process those results later.

“Zero-overhead scheduling” describes the effort to hide CPU work behind useful device work. Scheduling still consumes computation. [Sources: worker execution][worker]; [model runner][runner].

Specialized kernels support this execution:

| Component                        | Role                                                                      |
| -------------------------------- | ------------------------------------------------------------------------- |
| FlashMLA                         | Attention operations and associated execution support                     |
| DeepGEMM                         | Matrix multiplication and optimized expert computation                    |
| DeepEP                           | Distributed token dispatch, combination, and related communication        |
| DeepSelect                       | Selection in the sparse-attention indexer                                 |
| TileKernels and TileLang kernels | Fused transformations, quantization, remapping, and supporting operations |

The runtime includes both explicit expert dispatch/compute/combine paths and a fused Mega-MoE path. Fusion can reduce intermediate-memory traffic and launch overhead. [Sources: MoE implementation][moe]; [attention][attn]; [indexer][indexer].

The model also has an **Engram** path: token n-grams are hashed into distributed learned embedding tables, the relevant entries are retrieved, and a projected contribution is gated into hidden states. This is a learned lookup workload, separate from the attention cache for a particular request. [Source: Engram implementation][engram].

### 1.9 Reproducibility and structured output

**Batch invariance** aims to keep a request's numerical model results stable when the other requests sharing its batch change. The repository tests batched and individual execution along the same token trajectory, including probability-related outputs. [Source: batch-invariance tests][batch-test].

Deterministic generation additionally requires controlled randomness. The documented configuration enables batch invariance, disables variable-length speculative verification, and supplies a fixed `seq_seed` to `SamplingParams`:

```bash
DEEPINFER_BATCH_INVARIANT=1
DEEPINFER_ENABLE_MTP_VARLEN=0
```

This is a specific reproducibility recipe. It does not establish bitwise identity across different hardware, model weights, or arbitrary software configurations. [Sources: README][readme]; [sampling parameters][sampling-params].

For **structured output**, DeepInfer uses XGrammar to compile JSON schemas, regular expressions, or EBNF grammars. During generation, a matcher tracks the grammar state and masks illegal next tokens. These constraints enforce output structure; factual accuracy remains a property of the generated content. [Sources: grammar compiler][grammar]; [matcher][matcher].

### 1.10 Hardware and benchmark interpretation

The reviewed release lists NVIDIA SM100 GPUs and Huawei Ascend 950 NPUs with aarch64 hosts. Its requirements include Linux, GCC at least 13, Python 3.12, CUDA at least 13.2 for NVIDIA, and CANN 9.3 for Ascend. [Source: README][readme].

The published benchmark configurations use:

| Hardware          | Prefill devices | Decode devices |
| ----------------- | --------------: | -------------: |
| NVIDIA SM100      |          4 GPUs |        64 GPUs |
| Huawei Ascend 950 |          8 NPUs |        64 NPUs |

Each configuration runs within one scale-up domain. The charts describe throughput/latency tradeoffs under their specified conditions. [Source: README][readme].

The decode curves also use an explicit acceptance assumption. The documented sweep uses three draft tokens and assumes an average accepted fraction of 75%, converting measured step rates using

$$
1+3(0.75)=3.25
$$

output tokens per request per step. This is a plotting assumption rather than a measured acceptance rate. It is a different configuration from the runtime's default maximum draft length of five. [Source: example and benchmark documentation][examples].

The sweep disables variable-length verification for this measurement. The raw benchmark's decode-throughput accounting can instead count every draft as accepted, irrespective of the actual acceptance rate. These conventions matter when comparing useful output throughput between engines. No multi-accelerator benchmarks were executed for this document. [Sources: sweep script][sweep]; [example and benchmark documentation][examples].

### 1.11 A route through the source

| File                                                         | What to examine                                                       |
| ------------------------------------------------------------ | --------------------------------------------------------------------- |
| [`deepinfer/entrypoints/llm.py`][entry]                      | Request registration, iteration, output collection, and text decoding |
| [`deepinfer/engine/llm_engine.py`][engine]                   | Request lifecycle, scheduler integration, and worker coordination     |
| [`deepinfer/worker/worker.py`][worker]                       | Forward/post-process/sample overlap                                   |
| [`deepinfer/model_executor/models/v4_modules/mlp.py`][moe]   | Expert routing, communication, and computation                        |
| [`deepinfer/model_executor/eplb/policy.py`][eplb]            | Expert replication and placement policy                               |
| [`deepinfer/model_executor/models/mtp/dflash.py`][dflash]    | Draft computation and confidence prediction                           |
| [`csrc/engine/mtp_varlen.hpp`][mtp]                          | Verification-budget selection                                         |
| [`deepinfer/model_executor/models/v4_modules/yoco.py`][yoco] | Compaction at the producer/consumer boundary                          |

## 2. A worked example: why ice floats

### 2.1 The prompt, assumptions, and three kinds of state

We will follow this formatted completion prompt:

```text
Question: Why does ice float on water?
Answer in one short sentence:
```

Suppose the eventual answer is:

> Ice floats because it is less dense than liquid water.

The readable pieces shown below stand in for tokens. Their boundaries, expert placements, and acceptance outcomes are invented for explanation, not obtained from an actual inference run.

Assume that the engine is already running, its weights are loaded, and no reusable prefix state is available for this request. We use an illustrative four-GPU expert-parallel group with context parallelism disabled. Our request's attention belongs to GPU 0; the other GPUs handle attention for other requests and participate in the shared expert group.

We will track three objects:

| Object                     | Meaning                                                        |
| -------------------------- | -------------------------------------------------------------- |
| **Confirmed output**       | Tokens already committed to the answer                         |
| **Valid main-model cache** | Attention state for tokens already processed by the main model |
| **Draft tokens**           | Proposed future tokens awaiting verification                   |

These objects do not always cover the same positions. In particular, a token can be confirmed as output before it has passed through the main model.

The trace uses the public engine's normal mode, where the same worker group performs prefill and decode. Section 2.10 explains how a separate production prefill/decode deployment changes the surrounding arrangement.

### 2.2 Admission: the prompt becomes a request

The caller passes the prompt to `LLM.generate()`. The tokenizer converts it to integer token IDs. The engine creates a sequence record containing input tokens, request information, sampling settings, and cache bookkeeping, then adds it to the scheduler. [Sources: entry point][entry]; [engine][engine].

When the scheduler admits the request, it assigns cache blocks and any required state slot from preallocated pools. These mappings tell the kernels where to read and write this request's state. The worker group coordinates a prefill step for the admitted work. [Sources: block manager][blocks]; [scheduler][scheduler].

The request now has input tokens and allocated storage. It has not yet produced an answer.

### 2.3 Prefill: process the known prompt

The worker prepares the token positions and cache mappings and launches the main model. All prompt positions are known, so they can be processed together within the layer computations, subject to causal masking. Model layers themselves remain sequentially dependent. [Source: model runner][runner].

To see how our request uses several GPUs, follow the word-like token `ice` at one intermediate layer:

| Stage              | Location                                         | Operation                                                             |
| ------------------ | ------------------------------------------------ | --------------------------------------------------------------------- |
| Attention          | GPU 0                                            | Compute the token's representation using its permitted context        |
| Routing            | GPU 0                                            | Select logical experts and resolve physical copies                    |
| Expert computation | GPU 1 and GPU 3, among the selected destinations | Evaluate local experts on the dispatched token vector                 |
| Combination        | GPU 0                                            | Combine the returned contributions and the shared-expert contribution |
| Next layer         | GPU 0 for request-local attention                | Continue processing the updated representation                        |

The diagram in Figure 3 illustrates the same movement. The two remote destinations are a partial illustration, not a claim that the model selects exactly two experts. Each expert can batch our token with tokens from other requests. Different layers and positions can make different routing choices. [Source: MoE implementation][moe].

As the prompt traverses the model, the engine builds its attention state. “The cache covers the prompt” means that the appropriate compressed, shared, and local-window state is available for subsequent computation. [Source: local cache][cache].

### 2.4 Completed prefill: sample `Ice`

The final prompt position supplies the representation used to compute a next-token distribution. Suppose the sampler selects:

```text
Ice
```

The completed prefill itself produces this first answer token. [Source: sampling-input preparation][prepare-sample].

At this point:

| Object                 | State      |
| ---------------------- | ---------- |
| Confirmed answer       | `Ice`      |
| Valid main-model cache | The prompt |
| Real draft tokens      | None yet   |

The cache ends at the prompt because `Ice` has only been selected as a token ID. To predict what follows it, the engine must process `Ice` through the main model.

In the reviewed implementation, prefill sampling returns before DFlash emits real proposals. Internal placeholder draft slots may be initialized, but they are not learned draft tokens. [Source: sampler coordination][sampler].

### 2.5 Startup decode: process `Ice` and begin drafting

The next meaningful main-model input is:

```text
Ice
```

The engine reuses the prompt cache and processes the new position through attention and expert computation. Suppose its next-token sampler chooses:

```text
floats
```

The state is now:

| Object                                                | State          |
| ----------------------------------------------------- | -------------- |
| Confirmed answer                                      | `Ice floats`   |
| Valid main-model cache                                | Prompt + `Ice` |
| Latest confirmed token awaiting main-model processing | `floats`       |

Internal padding positions may also be processed during startup. This description follows the meaningful token progression without asserting that the physical batch contains exactly one row.

After target sampling in this decode step, the sampler calls DFlash. Using collected main-model features and the new final token, the draft computation proposes five tokens:

```text
["because", "it", "is", "a", "bit"]
```

The tentative continuation is:

> Ice floats **because it is a bit** …

Only `Ice floats` is confirmed. DFlash also supplies confidence estimates for scheduling the proposals. [Sources: sampler coordination][sampler]; [draft implementation][dflash].

### 2.6 First speculative round: accept a prefix and correct a rejection

#### Select four draft positions

Suppose the scheduler allocates four draft positions to this request. It selects

```text
["because", "it", "is", "a"]
```

and leaves `bit` unverified.

The choice of four is an assumption for this trace. Actual allocation depends on confidence estimates, execution costs, other active requests, and coordination across ranks. [Source: verification-budget scheduler][mtp].

#### Construct the main-model inputs

The last confirmed token, `floats`, has not yet passed through the main model. The new input positions are therefore

```text
["floats", "because", "it", "is", "a"]
```

The first token is already confirmed. The remaining four are proposals.

The model processes these positions together using the cache for the prompt and `Ice`. Each input position produces a next-token distribution:

| Newly processed input | Use of its next-token distribution                       |
| --------------------- | -------------------------------------------------------- |
| `floats`              | Verify the proposed `because`                            |
| `because`             | Verify the proposed `it`                                 |
| `it`                  | Verify the proposed `is`                                 |
| `is`                  | Verify the proposed `a`                                  |
| `a`                   | Supply a possible extra token if all four proposals pass |

The proposed sequence is available in advance, which permits these positions to be evaluated in one forward pass. Causal masking preserves the conditioning prefix of each row. [Source: sampling-input preparation][prepare-sample].

#### Accept three proposals and reject the fourth

Suppose the verification outcome is:

| Proposal  | Outcome  |
| --------- | -------- |
| `because` | Accepted |
| `it`      | Accepted |
| `is`      | Accepted |
| `a`       | Rejected |

Suppose the rejection-sampling correction is `less`.

Both “a bit …” and “less …” could be reasonable wording. The outcome is determined by the sampling procedure involving target and draft distributions, not by a separate factual or grammatical judge. Confidence allocated the work; it did not directly decide acceptance. [Source: rejection sampling][random].

The newly committed output is

```text
because it is less
```

and the confirmed answer becomes:

> Ice floats because it is less

The three accepted drafts remain. The rejected `a` is replaced by `less`. The distribution computed after the tentative `a` cannot supply the continuation after `less`, because it was conditioned on a different prefix. The fifth proposal, `bit`, was never selected for verification.

#### Update the valid cache

The forward pass processed

```text
floats because it is a
```

while the confirmed continuation is

```text
floats because it is less
```

The valid main-model cache consequently ends at `is`:

| Object                                                | State after this round              |
| ----------------------------------------------------- | ----------------------------------- |
| Confirmed answer                                      | `Ice floats because it is less`     |
| Valid main-model cache                                | Prompt + `Ice floats because it is` |
| Latest confirmed token awaiting main-model processing | `less`                              |

The state written for the rejected branch is excluded from the valid history. Its storage may remain allocated and be reused or overwritten. The scheduler adjusts the valid processed length according to accepted progress; it does not discard the entire earlier cache. [Sources: scheduler output processing][scheduler]; [cache-state bookkeeping][sequence].

### 2.7 Second speculative round: accept all five drafts and finish

DFlash now starts from the updated confirmed prefix ending in `less`. Suppose it proposes

```text
["dense", "than", "liquid", "water", "."]
```

and all five positions are selected for verification.

The main-model inputs are

```text
["less", "dense", "than", "liquid", "water", "."]
```

Again, the first position is the latest confirmed token awaiting main-model processing. The other five are proposals.

Suppose all proposals pass:

| Newly processed input | Result from its next-token distribution |
| --------------------- | --------------------------------------- |
| `less`                | Accept `dense`                          |
| `dense`               | Accept `than`                           |
| `than`                | Accept `liquid`                         |
| `liquid`              | Accept `water`                          |
| `water`               | Accept `.`                              |
| `.`                   | Sample an additional fresh token        |

Because all five proposals survived, the last row can supply an additional token. Suppose it supplies EOS.

The visible answer, with the end marker omitted for presentation, is:

> Ice floats because it is less dense than liquid water.

The valid cache covers the sentence through the period. EOS does not require another main-model forward to finish the request.

The scheduler checks stopping conditions while appending tokens, including EOS and output-length limits. The engine safely releases finished-request resources. The offline wrapper collects results, drains remaining in-flight outputs, and decodes token IDs. A streaming service could expose committed chunks as they become available; unverified proposals remain internal. [Sources: scheduler][scheduler]; [output construction][outputs]; [entry point][entry].

### 2.8 The complete logical trace

| Main-model pass     | New meaningful inputs            | Newly committed output            | Valid main-model cache ends at |
| ------------------- | -------------------------------- | --------------------------------- | ------------------------------ |
| Prefill             | The prompt                       | `Ice`                             | End of prompt                  |
| Startup decode      | `Ice`                            | `floats`                          | `Ice`                          |
| Speculative round 1 | `floats because it is a`         | `because it is less`              | `is`                           |
| Speculative round 2 | `less dense than liquid water .` | `dense than liquid water .` + EOS | `.`                            |

A cache ending at `is` means that valid state covers the prompt followed by `Ice floats because it is`.

The table follows useful logical computation. Internal padding, batching, and pipeline drainage can add implementation work.

It also shows the purpose of speculation: a single main-model forward can commit several output tokens. Draft computation, rejected verification work, communication, and sampling still cost time, so the number of logical passes is not itself a wall-clock speedup measurement.

### 2.9 Where asynchronous scheduling appears in this trace

The preceding narrative follows the dependency order. The CPU and accelerator do not have to complete every operation serially.

While the GPUs run the first speculative forward over `floats because it is a`, the CPU can finish processing the previous startup step. While the GPUs run the following forward over `less dense than liquid water .`, the CPU can process the preceding round's committed output, `because it is less`.

Device-side correction uses the previous step's sampled token IDs and acceptance counts to prepare the current inputs. This preserves the generation dependency while allowing CPU bookkeeping to lag behind device execution. [Source: worker execution][worker].

Each pass still performs the same distributed attention and expert operations described in Section 2.3. Speculation changes how many new positions are evaluated and committed; asynchronous scheduling changes how host-side control work overlaps that evaluation.

### 2.10 Longer prompts, repeated context, and the original “Hello” example

Our short question makes the state transitions easy to follow. A longer prompt exposes additional optimizations.

Suppose a 4,000-token article about freezing and density precedes the question. Prefill now has many more known positions and may be divided into chunks according to scheduling and memory budgets. The first answer token appears after the final required prompt chunk. The subsequent decode loop has the same structure as our example. [Source: scheduler][scheduler].

With bounded replay enabled, producer layers process the long prompt and preserve the representations needed for compressed attention state. Later consumer computation can retain only a bounded suffix of token rows. The reviewed recommendation is 140 retained tokens, and the reconstructed sliding-window state is approximate. This truncation provides little benefit when the entire prompt already fits within the retained suffix. [Sources: compaction][yoco]; [attention][attn]; [replay metadata][replay].

If another request supplies the same article with a different question, a production cache service can reuse compatible intermediate state for the shared token prefix and compute the remaining portion. This is reuse of model computation, rather than retrieval of a previously generated answer. A deployment with separate prefill and decode groups additionally transfers the prepared state to the decode engine before generation continues. [Source: deployment Q&A][deployment].

A prompt such as **“Hello”** traverses the same admission, prefill, sampling, caching, and decoding machinery. Its likely short output may reach EOS before many speculative rounds occur. The ice-floating example supplies enough output to make both branches visible: a verified draft prefix followed by a correction, and a fully accepted draft block followed by a fresh token.

[revision]: https://github.com/deepseek-ai/DeepInfer/commit/68f0edbe7f273b2465303b014a5b763b0d3643df
[readme]: https://github.com/deepseek-ai/DeepInfer/blob/68f0edbe7f273b2465303b014a5b763b0d3643df/README.md
[deployment]: https://github.com/deepseek-ai/DeepInfer/blob/68f0edbe7f273b2465303b014a5b763b0d3643df/doc/inference_deployment_qa.md
[entry]: https://github.com/deepseek-ai/DeepInfer/blob/68f0edbe7f273b2465303b014a5b763b0d3643df/deepinfer/entrypoints/llm.py
[engine]: https://github.com/deepseek-ai/DeepInfer/blob/68f0edbe7f273b2465303b014a5b763b0d3643df/deepinfer/engine/llm_engine.py
[worker]: https://github.com/deepseek-ai/DeepInfer/blob/68f0edbe7f273b2465303b014a5b763b0d3643df/deepinfer/worker/worker.py
[runner]: https://github.com/deepseek-ai/DeepInfer/blob/68f0edbe7f273b2465303b014a5b763b0d3643df/deepinfer/worker/model_runner.py
[cache]: https://github.com/deepseek-ai/DeepInfer/blob/68f0edbe7f273b2465303b014a5b763b0d3643df/deepinfer/worker/cache_engine.py
[parallel]: https://github.com/deepseek-ai/DeepInfer/blob/68f0edbe7f273b2465303b014a5b763b0d3643df/deepinfer/model_executor/parallel_utils/parallel_state.py
[moe]: https://github.com/deepseek-ai/DeepInfer/blob/68f0edbe7f273b2465303b014a5b763b0d3643df/deepinfer/model_executor/models/v4_modules/mlp.py
[eplb]: https://github.com/deepseek-ai/DeepInfer/blob/68f0edbe7f273b2465303b014a5b763b0d3643df/deepinfer/model_executor/eplb/policy.py
[dflash]: https://github.com/deepseek-ai/DeepInfer/blob/68f0edbe7f273b2465303b014a5b763b0d3643df/deepinfer/model_executor/models/mtp/dflash.py
[sampler]: https://github.com/deepseek-ai/DeepInfer/blob/68f0edbe7f273b2465303b014a5b763b0d3643df/deepinfer/model_executor/layers/sampler.py
[mtp]: https://github.com/deepseek-ai/DeepInfer/blob/68f0edbe7f273b2465303b014a5b763b0d3643df/csrc/engine/mtp_varlen.hpp
[mtp-gpu]: https://github.com/deepseek-ai/DeepInfer/blob/68f0edbe7f273b2465303b014a5b763b0d3643df/deepinfer/model_executor/layers/tilelang_ops/cuda/schedule_mtp_varlen.py
[random]: https://github.com/deepseek-ai/DeepInfer/blob/68f0edbe7f273b2465303b014a5b763b0d3643df/deepinfer/model_executor/layers/tilelang_ops/random_sampling.py
[yoco]: https://github.com/deepseek-ai/DeepInfer/blob/68f0edbe7f273b2465303b014a5b763b0d3643df/deepinfer/model_executor/models/v4_modules/yoco.py
[attn]: https://github.com/deepseek-ai/DeepInfer/blob/68f0edbe7f273b2465303b014a5b763b0d3643df/deepinfer/model_executor/models/v4_modules/attn.py
[replay]: https://github.com/deepseek-ai/DeepInfer/blob/68f0edbe7f273b2465303b014a5b763b0d3643df/csrc/engine/input_metadata/prepare_tensor_input_v4.cpp
[yoco-tests]: https://github.com/deepseek-ai/DeepInfer/blob/68f0edbe7f273b2465303b014a5b763b0d3643df/examples/yoco/README.md
[indexer]: https://github.com/deepseek-ai/DeepInfer/blob/68f0edbe7f273b2465303b014a5b763b0d3643df/deepinfer/model_executor/models/v4_modules/index_attn.py
[engram]: https://github.com/deepseek-ai/DeepInfer/blob/68f0edbe7f273b2465303b014a5b763b0d3643df/deepinfer/model_executor/models/v4_modules/engram.py
[batch-test]: https://github.com/deepseek-ai/DeepInfer/blob/68f0edbe7f273b2465303b014a5b763b0d3643df/tests/models/test_batch_invariant.py
[sampling-params]: https://github.com/deepseek-ai/DeepInfer/blob/68f0edbe7f273b2465303b014a5b763b0d3643df/deepinfer/sampling_params.py
[grammar]: https://github.com/deepseek-ai/DeepInfer/blob/68f0edbe7f273b2465303b014a5b763b0d3643df/deepinfer/structure_output/compiler.py
[matcher]: https://github.com/deepseek-ai/DeepInfer/blob/68f0edbe7f273b2465303b014a5b763b0d3643df/deepinfer/structure_output/matcher.py
[examples]: https://github.com/deepseek-ai/DeepInfer/blob/68f0edbe7f273b2465303b014a5b763b0d3643df/examples/README.md
[sweep]: https://github.com/deepseek-ai/DeepInfer/blob/68f0edbe7f273b2465303b014a5b763b0d3643df/examples/sweep/run_sweep.sh
[blocks]: https://github.com/deepseek-ai/DeepInfer/blob/68f0edbe7f273b2465303b014a5b763b0d3643df/csrc/engine/block_manager.hpp
[scheduler]: https://github.com/deepseek-ai/DeepInfer/blob/68f0edbe7f273b2465303b014a5b763b0d3643df/csrc/engine/scheduler.hpp
[prepare-sample]: https://github.com/deepseek-ai/DeepInfer/blob/68f0edbe7f273b2465303b014a5b763b0d3643df/csrc/engine/prepare_sample.cpp
[sequence]: https://github.com/deepseek-ai/DeepInfer/blob/68f0edbe7f273b2465303b014a5b763b0d3643df/csrc/engine/sequence.hpp
[outputs]: https://github.com/deepseek-ai/DeepInfer/blob/68f0edbe7f273b2465303b014a5b763b0d3643df/csrc/engine/outputs.hpp

