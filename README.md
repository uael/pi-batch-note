# pi-batch-note

Helps a [Pi](https://pi.dev) agent read a whole step in one codemode script.

Each codemode script costs one model request, which rereads the whole context. Agents that explore code often make one search or one read per script, and keep that habit from their own earlier scripts more than from the rules of their prompt. At the third such script in a row, this extension adds a short note to the result: put the reads of a step in one script, with whole definitions and parallel searches. The note alone still left agents making one read per script, so the next such script does not run: the agent gets the same advice as the reason of the refusal.

The note costs about 50 tokens, and a script with two calls or more, or one that does anything but read, resets the count. Each new prompt resets it too.

## Install

```sh
pi install git:github.com/uael/pi-batch-note
```

## Use

Nothing to call. The note names `tools.definitions`, which [pi-read-definitions](https://github.com/uael/pi-read-definitions) gives.
