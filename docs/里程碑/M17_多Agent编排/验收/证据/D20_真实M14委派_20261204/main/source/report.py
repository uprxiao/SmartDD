def summarize(accepted):
    """Summarize accepted expenses using integer amounts in RMB cents."""
    result = {
        'count': 0,
        'requested': 0,
        'approved': 0,
        'by_employee': {},
        'by_category': {},
        'capped_count': 0,
    }
    for record in accepted:
        reimbursable = record['reimbursable']
        employee = record['employee']
        category = record['category']
        result['count'] += 1
        result['requested'] += record['cents']
        result['approved'] += reimbursable
        result['by_employee'][employee] = (
            result['by_employee'].get(employee, 0) + reimbursable
        )
        result['by_category'][category] = (
            result['by_category'].get(category, 0) + reimbursable
        )
        if record['reason'] == 'capped':
            result['capped_count'] += 1
    return result
