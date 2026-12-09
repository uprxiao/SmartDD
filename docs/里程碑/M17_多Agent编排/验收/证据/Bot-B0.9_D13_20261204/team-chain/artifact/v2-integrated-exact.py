def matches_status(task, status):
    if status is None or status == "":
        return True
    return task["status"] == status

def filter_tasks(tasks, status, query):
    q = None if query is None or query == "" else query.casefold()
    result = []
    for row in tasks:
        if matches_status(row, status) and (q is None or q in row["title"].casefold()):
            result.append(row)
    return result
