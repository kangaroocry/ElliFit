"""Bounded joint X/Y/Z fit starting at one member of a completed X/Y search."""
import numpy as np
from pydantic import Field
from scipy.optimize import least_squares

from .core import (FitRequest, Objective, Parameter, Validated, comparison_curve,
                   finite_number, get, parameter_details, parameter_symbol, put, simulate)
from .diagnostics import verify_candidates
from .measurement_plan import family_values
from .statistics import parameter_uncertainty


class LocalFitInput(Validated):
    solution_index: int = Field(ge=0)
    alias_index: int = Field(ge=0)
    path: str
    lower: float
    upper: float


class LocalFitRequest(FitRequest):
    parameters: list[Parameter] = Field(min_length=3, max_length=3)


def refine_solution(request, solutions, selection, cancel=None):
    if len(request.parameters) != 2:
        raise ValueError('Für die XYZ-Verfeinerung zuerst eine globale X/Y-Suche durchführen.')
    if selection.solution_index >= len(solutions):
        raise ValueError('Die gewählte Ausgangslösung fehlt in diesem Fit.')
    source = solutions[selection.solution_index]
    if selection.alias_index >= source['alias_count']:
        raise ValueError('Diese Wiederholung liegt außerhalb der Periodenfamilie.')

    z_parameter = Parameter(path=selection.path, lower=selection.lower, upper=selection.upper, scale='linear')
    parameters = [*request.parameters, z_parameter]
    # Scaling the local k derivative linearly at zero avoids the almost-flat
    # numerical derivative of the global log1p grid near its smallest value.
    local_parameters = [p.model_copy(update={'scale': 'linear'}) if p.lower == 0 else p for p in parameters]
    local = LocalFitRequest(**dict(request, parameters=local_parameters))
    model = request.model.model_dump()
    z0 = get(model, z_parameter.path)
    if not z_parameter.lower <= z0 <= z_parameter.upper:
        raise ValueError('Der lokale Bereich muss den Z-Startwert aus dem Fitmodell einschließen.')
    xy = family_values(request.parameters, source, selection.alias_index)
    start_values = [*xy, z0]
    obj = Objective(local, cancel)
    start = np.clip(obj.encode(start_values)[0], 0, 1)
    start_q = obj.scalar(start)
    if start_q >= 1e90:
        raise ValueError('Die Zielfunktion ist am gewählten Startpunkt unbestimmt.')
    fit = least_squares(obj.residual, start, bounds=(0., 1.), jac='3-point', x_scale='jac',
                        ftol=1e-12, xtol=1e-12, gtol=1e-13, max_nfev=500)
    if not fit.success:
        raise ValueError('Der lokale Fit ist nicht konvergiert. Startlösung oder Z-Bereich prüfen.')
    optimum = min([(start, start_q), (fit.x, obj.scalar(fit.x))], key=lambda item: item[1])
    (best, _), = verify_candidates(obj, [optimum])
    physical = start_values if np.array_equal(best, start) else obj.decode(best)[0]
    values = np.clip(physical, [p.lower for p in parameters], [p.upper for p in parameters]).tolist()
    # Score the exported physical values, including exact boundaries and the
    # original periodic member, without a second log-coordinate round trip.
    d, p = simulate(model, obj.obs.angles, [start_values, values], obj.paths)
    start_q, q = map(float, obj.analysis.sse(d, p))
    start_rms, rms = map(finite_number, obj.analysis.raw_rms(d, p))
    if not np.isfinite([start_q, q]).all() or q > start_q + 128 * np.finfo(float).eps * max(1., start_q):
        raise ValueError('Die lokale Verfeinerung konnte den Ausgangsfit nicht bestätigen.')
    sensitivity = parameter_uncertainty(obj, values)
    rank = sensitivity['sensitivity_rank']
    angle_count = len(obj.obs.geometry_angles)
    warnings = []
    if angle_count == 1:
        warnings.append('Der XYZ-Fit ist unterbestimmt. Ein Einfallswinkel liefert für drei freie Parameter höchstens zwei unabhängige Messgrößen. Wiederholungen am selben Winkel liefern dieselbe Geometrie.')
    elif rank < 3 or sensitivity['weak']:
        warnings.append('Änderungen einzelner Parameter sind für die Messung kaum unterscheidbar. Andere Wertekombinationen können ähnlich gut passen.')
    coupled_pairs = sensitivity.get('coupled_pairs', [])
    if len(coupled_pairs) == 3:
        warnings.append('Alle drei Parameter sind stark gekoppelt. Eine Änderung eines Werts lässt sich lokal durch Änderungen der anderen ausgleichen.')
    elif coupled_pairs:
        names = [' / '.join(parameter_symbol(model, path) for path in pair['paths']) for pair in coupled_pairs]
        warnings.append('Starke lokale Kopplung bei ' + ', '.join(names) + '. Änderungen dieser Parameter können sich gegenseitig kompensieren.')
    boundaries = []
    for i, (p, value) in enumerate(zip(parameters, best)):
        if min(value, 1 - value) > 1e-6:
            continue
        side = 'lower' if value < .5 else 'upper'
        physical_zero = side == 'lower' and p.lower == 0
        boundaries.append(dict(path=p.path, side=side, physical_zero=physical_zero))
        name = parameter_symbol(model, p.path)
        limit = ('physikalischen Nullgrenze' if physical_zero else
                 ('lokalen ' if i == 2 else 'globalen ') + ('Untergrenze' if side == 'lower' else 'Obergrenze'))
        warnings.append(f'{name} liegt an der {limit}.')
    for p, value in zip(parameters, values):
        put(model, p.path, value)
    return dict(
        kind='local_xyz', origin=dict(rank=source['rank'], member=selection.alias_index + 1 if source['periodic'] else None),
        parameters=[parameter_details(model, p) for p in parameters],
        start_values=start_values, values=values, start_q=start_q, q=q,
        start_rmse_deg=start_rms, rmse_deg=rms, angle_count=angle_count, sensitivity_rank=rank,
        weak=sensitivity['weak'], coupled_pairs=coupled_pairs, boundaries=boundaries, warnings=warnings,
        curve=comparison_curve(model, request.parameters, values[:2], obj.obs.geometry_angles))
