"""Formatting helpers for the tiny-calc package."""


def format_number(value, digits=2):
    if isinstance(value, float):
        return f"{value:.{digits}f}".rstrip("0").rstrip(".")
    return str(value)


def format_expression(op, a, b, result):
    symbols = {"add": "+", "subtract": "-", "multiply": "*", "divide": "/"}
    return f"{format_number(a)} {symbols.get(op, op)} {format_number(b)} = {format_number(result)}"
