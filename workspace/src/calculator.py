"""A tiny calculator with a running history."""

HISTORY = []


def add(a, b):
    result = a + b
    HISTORY.append(("add", a, b, result))
    return result


def subtract(a, b):
    result = a - b
    HISTORY.append(("subtract", a, b, result))
    return result


def multiply(a, b):
    result = a * b
    HISTORY.append(("multiply", a, b, result))
    return result


def divide(a, b):
    result = a / b
    HISTORY.append(("divide", a, b, result))
    return result


def last_result():
    return HISTORY[-1][-1] if HISTORY else None
