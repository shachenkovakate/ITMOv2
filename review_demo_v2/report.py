"""Учебный пример межфайловой ошибки. Не используется приложением."""

from .average import average_score


def score_report(scores):
    """Вернуть средний балл для отчёта, используя общую функцию."""
    return {"average": average_score(values=scores)}
