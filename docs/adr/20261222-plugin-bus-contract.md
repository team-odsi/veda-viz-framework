# Plugin Bus Contract

- **Status**: Accepted
- **Date**: 2026-12-22
- **Deciders**: MMGIS Core Team
- **Tags**: plugins, event-bus, contract, wiring, marketplace
- **Extends**: [Plugin Communication Model](./20260209-plugin-communication-model.md)

---

## Executive Summary

Every channel on the `mmgisAPI` bus is **declared once**, with its payload and a description. Core
channels are declared in TypeScript, and a plugin's channels in its `config.json`. The bus is
checked against the declarations in development and in tests, and the reference docs are generated
from them.

Plugins will also declare **inputs and outputs**. A mission's configuration connects one plugin's
output to another's input, so neither plugin names the other.

The declarations, the checks and the generated docs exist. State channels, inputs and outputs,
connections and iframe support are **not built yet**. See
[What exists and what does not](#what-exists-and-what-does-not).

---

## Context

The Plugin Communication Model gave plugins one way to talk: `emit`/`on` for events and
`request`/`provide` for questions. It says how messages travel. It does not say which messages
exist, what they carry, or how two plugins that do not know each other are put together.

That has led to these problems:

- Many channels were not in the reference, and some documented payloads were wrong. The docs said
  `tool:change` carried `toolName`; the code sent `activeToolName`.
- Names followed no rule. Both `layer:` and `layers:` were used, and `layerName` often held a UUID.
- Plugins emit names that belong to core or to another plugin. A listener cannot tell who is
  responsible for a message.
- Some messages carry live objects or functions. Those cannot be sent to an iframe, which is where
  marketplace plugins will run.
- To use another plugin's data, a plugin has to contain that plugin's channel name. Swapping one
  date picker for another then means a code change.

A person building a dashboard should be able to connect plugins without code. For that, the
connections have to be described as data that a tool can read and check.

---

## Decision

### 1. Three kinds of channel

| Kind | Meaning | Name | Example |
|------|---------|------|---------|
| State | Has a current value. A new subscriber gets it at once, then every change. | A noun | `time:window` |
| Event | Something happened. | Past tense | `layers:orderChanged` |
| Command | Ask for something and get an answer. | A verb, or `get…` for a read | `layers:setOrder` |

State is its own kind because neither of the other two is right for "the current value":

- **Events alone** miss late subscribers. A chart that loads after a date was picked stays blank
  until the date changes again. Each plugin would have to keep its own copy of the last value.
- **Requests alone** do not say when the value changed. The plugin has to poll, or listen to a
  second channel that tells it to ask again, and keep the two in step.

### 2. Every channel has one owner

Only the owner emits, publishes or provides a name. Core owns `map:`, `layers:`, `time:` and its
other names. A plugin owns `plugin:<id>:`, where `id` is declared in its `config.json`.

To change something you do not own, send a command to its owner. The owner makes the change and
announces it, so everyone hears about it whoever asked.

A few channels do not follow this yet: `layer:visibilityChange` is still emitted by the panels that
switch layers, and `plugin:comparison:startWith…` by the plugins that open a comparison. Classic
tools keep the names they have.

**Names.** Collections are plural (`layers:`) and single things singular (`map:`). A layer is
identified by `layerId`. Pointer, camera and drawing events on the map (`map:click`, `map:moveend`,
`map:drawcomplete`) are an exception to the past tense: they keep the names map libraries use.

**Changing a name.** The old name has to keep working, because saved missions and outside pages can
contain it. The bus holds a table of old names. A listener under an old name receives the payload
that name had, without any live objects, and the console warns once. An old event that is now a
command can still be emitted, but its listeners do not hear plugins that request the command. Old
names have no removal date, so a rename is a lasting cost and should be rare.

**Emitting a command** calls its owner and drops the answer. Buttons in saved missions rely on this.

### 3. Shared types have names and are checked at run time

Payloads are described with [Zod](https://zod.dev) schemas. Types that several channels use, such
as `TimeWindow` or `Feature`, have a name. One definition gives the run-time check and the text in
the docs. Code that uses a payload still declares its own TypeScript type. A plugin refers to a
type by its name in `config.json`:

```json
{
  "id": "example",
  "events": {
    "picked": { "type": "FeatureSelection", "doc": "The user picked a feature." }
  }
}
```

A plugin can also describe a payload in plain text. That text is only for the docs and is not
checked.

The checks look for three things: the name is declared, the payload has the declared shape, and the
payload can be copied to another window. A channel that cannot meet the last one is marked `local`,
which means only plugins bundled with the app can use it. A test holds the list of `local`
channels, so adding one is a deliberate choice.

| Where | What a problem does |
|-------|---------------------|
| Development | Prints a console error, once per channel and problem. The message is still delivered. |
| Tests | Fails the test, when it uses the real bus. Specs that replace the bus with a fake one are not checked. |
| Production | Nothing. Neither the checks nor the schemas are loaded. |

The Plugin Communication Model decided that production validates only marketplace plugins. That
still holds: the future iframe bridge will always check what comes from an iframe.

### 4. Plugins declare inputs and outputs, and a mission connects them

A plugin declares what it can take and what it can give, each with a type:

```json
{ "id": "area-picker", "outputs": { "area": { "type": "Feature" } } }
```

```json
{ "id": "statistics", "inputs": { "area": { "type": "Feature" }, "period": { "type": "TimeWindow" } } }
```

The mission's configuration connects them:

```json
"connections": {
  "statistics.area":   ["area-picker.area"],
  "statistics.period": ["time:window"]
}
```

- Two ends can be connected when their type names are the same. A person choosing connections can be
  shown only the ones that fit.
- A source can be a plugin's output or a core state channel, as `time:window` is above. A plugin
  that needs the time does not need a date picker plugin.
- An input takes one source unless it declares that it accepts several.
- Core remembers the last value of each output, so the order in which plugins load does not matter.
- Connections are read when the mission loads. They do not change while it runs.

The plugin code only uses its own names, `area` and `period`. Replacing the area picker with another
plugin that outputs a `Feature` is a change to the mission, not to the code.

### 5. Connections carry values, not instructions

An output is what the user chose or what the plugin produced. It is never "open", "run" or "clear".
The receiving plugin decides what a new value means for it.

If plugins could send each other instructions, the sender would have to know what the receiver can
do, and the two would be tied together again. Values also make replay safe. A plugin that loads
late can be given the current area, but replaying an old "run" would repeat an action nobody asked
for.

Commands remain the way to ask **core** to do something. Plugins can declare commands too, and some
existing plugins call each other's. That ties them together, so once connections exist they should
be used instead.

### 6. Docs are generated from the declarations

The channel tables in the Event Bus reference are written from the declarations. A second page lists
who sends and who uses each channel, found by reading the source. Tests fail when either is out of
date, or when the source uses a name that is not declared. The text around the tables is still
written by hand.

---

## Alternatives considered

### How to describe payloads

**TypeScript types only.** This is the smallest option and adds no dependency. But the types are
gone when the app runs. They cannot check tools written in JavaScript, plugins from elsewhere or
messages from an iframe, and a configuration screen cannot read them.

**JSON Schema everywhere.** Plugins could invent any type without a change to core. But then
deciding whether an output fits an input means comparing two schemas. That is hard to do correctly
and hard to explain to someone who does not write code. Comparing two names is simple. The cost is
that a new shared type needs a change to core.

### How to connect plugins

**Type event names into the configuration.** This needs little new code, and some plugins already
work this way. But the person has to know the names, a typing mistake fails silently, and nothing
can say whether the two ends fit.

**Let plugins name each other in code.** This is what happens today. It is simple for one pair of
plugins, but it means that neither can be swapped without editing the other.

**Let connections trigger commands.** An event from one plugin could run a command in another. We
traced the existing plugin flows and found that each can be expressed as a value instead. This can
be added later if an action turns up that cannot.

### How to deliver the current value

**Events only** and **requests only** are ruled out for the reasons in section 1.

**A status with every value**, such as "not connected", "empty" or "source gone". This tells a
plugin more, but every plugin then has to handle every case. An empty value, plus a way to ask
whether an input is connected, covers the flows we have.

---

## What exists and what does not

| Part | State |
|------|-------|
| Declarations for core channels, and for plugin events and commands | Built |
| Checks in development and tests | Built |
| Generated channel tables and connection page | Built |
| Consistent names and payloads, with the old names still accepted | Built |
| Core refusing a name used by someone other than its owner | Not built |
| State channels, including `time:window` | Not built |
| Plugin inputs and outputs | Not built |
| `connections` in the mission configuration | Not built |
| A screen for making connections | Not built, needs its own design |
| Running plugins in iframes, and checking their messages in production | Not built, needs its own design |

Until state channels exist, plugins keep using `time:changed` with `time:getStart`,
`time:getCurrent` and `time:getEnd`.

The details of inputs, outputs and connections may change. They should be tried on one real flow
before they are built in full.

---

## Consequences

**Positive**

- A wrong name or payload is reported where it is sent, with the channel and field named.
- The reference cannot list a payload that the declarations do not have.
- New channels that could not work in an iframe are noticed when they are written.
- Once connections exist, plugins with the same types can be swapped without code changes.

**Negative / trade-offs**

- Adding a channel means declaring it, or a test fails.
- Core gains a dependency on Zod. Production does not load it for these checks.
- A new shared type needs a change to core, even when only plugins use it.
- The checks see only what runs. A wrong payload on a path that no test or developer reaches goes
  unnoticed.
- Payloads that a plugin describes in plain text are not checked.
- The table of old names only grows.
