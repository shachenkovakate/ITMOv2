"""Учебный пример для проверки восстановления AI-ревью."""

def average_score(scores):
    """Вернуть средний балл; для пустого списка вернуть 0."""
    if not scores:
        return 0
    return sum(scores) / len(scores)
