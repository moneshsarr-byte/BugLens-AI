import { CodePreset } from '../types/analysis';

export const CODE_PRESETS: CodePreset[] = [
  {
    id: 'off-by-one',
    title: 'Off-by-One Loop & Empty List',
    badge: 'IndexError + ZeroDivision',
    difficulty: 'Beginner',
    language: 'python',
    description: 'Calculates pairwise differences and average, crashing at the last element or on empty input.',
    code: `def average_step_growth(scores):
    if len(scores) = 0:
        return 0
    diffs = []
    for i in range(len(scores)):
        step = scores[i + 1] - scores[i]
        diffs.append(step)
    return sum(diffs) / len(diffs)


print(average_step_growth([10, 15, 22, 30]))`,
    errorMessage: `Traceback (most recent call last):
  File "main.py", line 11, in <module>
    print(average_step_growth([10, 15, 22, 30]))
  File "main.py", line 6, in average_step_growth
    step = scores[i + 1] - scores[i]
IndexError: list index out of range`,
  },
  {
    id: 'mutable-default',
    title: 'Mutable Default & Missing Return',
    badge: 'Logic Bug',
    difficulty: 'Intermediate',
    language: 'python',
    description: 'Shared mutable list across function calls plus string-int concatenation bug.',
    code: `def add_task(task, items=[]):
    items.append(task)
    count = len(items)
    print("Total tasks: " + count)
    return items


first = add_task("Write tests")
second = add_task("Fix bug")
print(second)`,
    errorMessage: `Traceback (most recent call last):
  File "tasks.py", line 8, in <module>
    first = add_task("Write tests")
  File "tasks.py", line 4, in add_task
    print("Total tasks: " + count)
TypeError: can only concatenate str (not "int") to str`,
  },
  {
    id: 'dict-keyerror',
    title: 'Unsafe Dict Lookup & Typo',
    badge: 'KeyError + NameError',
    difficulty: 'Beginner',
    language: 'python',
    description: 'Reads optional user profile keys directly and has a misspelled variable name.',
    code: `def format_user_badge(user):
    username = user["name"]
    role = user["role"]
    badge = f"{usernam} ({role})"
    return badge


profile = {"name": "Avery"}
print(format_user_badge(profile))`,
    errorMessage: `Traceback (most recent call last):
  File "app.py", line 9, in <module>
    print(format_user_badge(profile))
  File "app.py", line 3, in format_user_badge
    role = user["role"]
KeyError: 'role'`,
  },
  {
    id: 'syntax-colon',
    title: 'Missing Colon & Unclosed Paren',
    badge: 'SyntaxError',
    difficulty: 'Beginner',
    language: 'python',
    description: 'Classic syntax slip-ups in conditional checks and function return expressions.',
    code: `def calculate_discount(price, is_member)
    if is_member
        discount = price * 0.2
    else:
        discount = 0
    return round(price - discount, 2


print(calculate_discount(100, True))`,
    errorMessage: `  File "checkout.py", line 1
    def calculate_discount(price, is_member)
                                            ^
SyntaxError: expected ':'`,
  },
  {
    id: 'recursion-guard',
    title: 'Zero Guard & Built-in Shadowing',
    badge: 'ZeroDivision + Shadowing',
    difficulty: 'Intermediate',
    language: 'python',
    description: 'Shadows Python built-in `sum` / `list` and divides without guarding empty collections.',
    code: `def compute_mean(numbers):
    total = 0
    for num in numbers:
        total += num
    mean = total / len(numbers)
    return mean


list = [4, 8, 12]
print(compute_mean([]))`,
    errorMessage: `Traceback (most recent call last):
  File "stats.py", line 10, in <module>
    print(compute_mean([]))
  File "stats.py", line 5, in compute_mean
    mean = total / len(numbers)
ZeroDivisionError: division by zero`,
  },
];
