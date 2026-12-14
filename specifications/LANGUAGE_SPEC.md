# Scalar surface language — 0.1.0-alpha.3

This reference describes the implemented subset, not the full language vision. The parser lowers directly into unvalidated IR; `Runtime` performs structural and semantic validation before execution. A successful parse alone does not imply an admissible program (e.g. a 129-character identifier may parse but is rejected by Runtime). Conditional expressions in IR are not exposed in the current text syntax. Use ASCII identifiers (`[A-Za-z_][A-Za-z_0-9]*`, maximum 128 characters), double-quoted JSON strings, decimal numbers, `true`, `false`, `null`, whitespace, `//` line comments (ending at LF, CR, CRLF, U+2028 or U+2029) and optional semicolons between statements. Newlines are whitespace rather than mandatory separators. Reserved words: `signal derive event on print emit after every request then true false null ms seconds minutes`.

```ebnf
program     = { declaration | statement | ";" } ;
declaration = "signal" identifier "=" scalar-literal
            | "derive" identifier "=" expression
            | "event" identifier "(" [ identifiers ] ")"
            | "on" identifier "(" [ identifiers ] ")" block ;
block       = "{" { statement | ";" } "}" ;
statement   = identifier "=" expression
            | "print" "(" expression ")"
            | "emit" identifier "(" [ arguments ] ")"
            | "request" identifier "(" expression ")" "then" identifier
            | ("after" | "every") duration block ;
duration    = decimal ("ms" | "seconds" | "minutes") ;
scalar-literal = [ "-" ] decimal | string | "true" | "false" | "null" ;
decimal     = digit { digit } [ "." digit { digit } ] ;
```

A signal initializer must be a scalar literal syntactically (including a single optional minus before a decimal number). Parenthesized literals, binary operations and repeated prefix minus are not permitted in this position. Numeric negative zero is normalized to zero. Parenthesized expressions, prefix numeric minus, binary `* / + - < == && ||` are supported. Precedence from highest to lowest: prefix minus, `* /`, `+ -`, `<`, `==`, `&&`, `||`. Binary operators are left-associative. IR conditional expressions exist, but have no surface syntax yet. No implicit type coercion. The event handler parameter names/order must match the declared event exactly. Declarations can appear before or after use; top-level statements are executed as bootstrap after initialization. Timer blocks do not capture event parameters. Duration literals are interpreted as exact base-10 rationals, multiplied by the unit factor (1, 1000, 60000 respectively). Only exact nonnegative integer milliseconds up to 9007199254740991 are accepted; repeat duration must be positive. No binary64 rounding is used in this conversion. For example, `1.001 seconds` means 1001 ms, `0.00005 minutes` means 3 ms, and `1.001 ms` is rejected. Other numeric expressions still use finite binary64 values. Runtime has additional size/depth limits.

## Simulated effects

```flow
event result(id, ok, value)
on result(id, ok, value) { print(ok) print(value) }
request mock(42) then result
```

`mock` is a host capability, not a function or event. Its payload is one scalar expression. The reply event must be declared with three parameters in positional order (ID, boolean success, scalar result/error data). Any event designated a reply by any request site is reserved for result delivery; `emit` and ordinary `inject` cannot target it. A host may grant a capability with one of `scalar`, `number`, `boolean`, `string`, `null`. The default grants are empty. Missing permission faults with `E_CAPABILITY`, wrong payload type with `E_TYPE`. Request IDs are assigned by the runtime and may contain gaps. The source cannot select its own ID, supply a grant, or synchronously obtain a result. See runtime contract for host script usage.

Functions, collections, user-defined local variables, arbitrary loops, components and state machines are not supported by this subset.
