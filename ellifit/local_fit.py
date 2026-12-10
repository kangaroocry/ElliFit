"""Bounded local refinements from a selected member of a completed X/Y search."""
import numpy as np
from pydantic import Field, model_validator
from scipy.optimize import least_squares

from .core import (Cancelled, FitRequest, Objective, Parameter, Validated, comparison_curve,
                   finite_number, get, longitudinal, parameter_details, parameter_symbol, put, simulate)
from .diagnostics import verify_candidates
from .measurement_plan import family_values
from .statistics import parameter_uncertainty


class LocalParameterInput(Validated):
    path: str
    lower: float
    upper: float
    start: float | None = None


class LocalFitInput(Validated):
    solution_index: int = Field(ge=0)
    alias_index: int = Field(ge=0)
    extra_parameters: list[LocalParameterInput] = Field(min_length=1, max_length=4)
    check_stability: bool = True

    @model_validator(mode='before')
    @classmethod
    def accept_single_parameter_request(cls, data):
        keys = ('path', 'lower', 'upper')
        if isinstance(data, dict) and 'extra_parameters' not in data and all(k in data for k in keys):
            data = data.copy()
            data['extra_parameters'] = [{k: data.pop(k) for k in keys}]
            data.setdefault('check_stability', False)
        return data


class LocalFitRequest(FitRequest):
    parameters: list[Parameter] = Field(min_length=3, max_length=6)


def _starting_points(obj, values, check_stability):
    """Probe each free coordinate in both feasible directions, close in optical phase as well as value."""
    yield None, values.copy()
    if not check_stability:
        return
    model = obj.req.model.model_dump()
    for path, value in zip(obj.paths, values):
        put(model, path, value)
    sines = np.sin(np.deg2rad(obj.obs.geometry_angles))

    def optical_lengths(layers):
        tangent = model['ambient']['n'] * sines
        return np.array([film['thickness_nm'] * longitudinal(complex(film['n'], film['k']), tangent)
                         for film in layers])

    for i, par in enumerate(obj.req.parameters):
        if obj.cancel.is_set():
            raise Cancelled()
        path, v = par.path, values[i]
        field = path.split('.')[-1]
        scale = max(abs(v), .05 if field == 'k' else 1.)
        step = min(.05 * (par.upper - par.lower), .02 * scale)
        layers = (model['layers'] if path.startswith('ambient.') else
                  [model['layers'][int(path.split('.')[1])]] if path.startswith('layers.') else [])
        reference = optical_lengths(layers)
        for target in (max(par.lower, v-step), min(par.upper, v+step)):
            # High optical orders can have many fringes inside a 2 % change.
            # Limit change in complex one-way optical thickness to lambda/40.
            while target != v and layers:
                put(model, path, target)
                if np.max(np.abs(optical_lengths(layers) - reference)) <= model['wavelength_nm'] / 40:
                    break
                halfway = v + (target-v) / 2
                target = v if halfway == target else halfway
            put(model, path, v)
            if abs(target-v) > 16 * np.finfo(float).eps * max(abs(v), abs(target), np.finfo(float).tiny):
                seed = values.copy()
                seed[i] = target
                yield i, seed


def _scores(obj, vectors):
    delta, psi = simulate(obj.model, obj.obs.angles, vectors, obj.paths)
    return list(zip(map(finite_number, obj.analysis.sse(delta, psi)),
                    map(finite_number, obj.analysis.raw_rms(delta, psi))))


def _solve_start(obj, values):
    start = np.clip(obj.encode(values)[0], 0, 1)
    start_q = obj.scalar(start)
    if start_q >= 1e90:
        raise ValueError('Die Zielfunktion ist am Startpunkt unbestimmt.')
    fit = least_squares(obj.residual, start, bounds=(0., 1.), jac='3-point', x_scale='jac',
                        ftol=1e-12, xtol=1e-12, gtol=1e-13, max_nfev=500)
    if not fit.success:
        raise ValueError('Der lokale Fit ist innerhalb des Rechenlimits nicht konvergiert.')
    optimum = min([(start, start_q), (fit.x, obj.scalar(fit.x))], key=lambda item: item[1])
    (best, _), = verify_candidates(obj, [optimum])
    physical = values if np.array_equal(best, start) else obj.decode(best)[0]
    params = obj.req.parameters
    result = np.clip(physical, [p.lower for p in params], [p.upper for p in params]).tolist()
    # Report scores at the exact physical values, including zero and periodic members.
    (start_q, _), (q, rms) = _scores(obj, [values, result])
    if start_q is None or q is None or q > start_q + 128 * np.finfo(float).eps * max(1., start_q):
        raise ValueError('Das lokale Minimum konnte gegenüber seinem Startwert nicht bestätigt werden.')
    return dict(values=result, q=q, rmse_deg=rms)


def _stability(runs, winner, params, tolerance_deg, enabled):
    valid = [r for r in runs if 'values' in r]
    comparable = []
    for r in valid:
        rms = r['rmse_deg']
        r['comparable'] = (rms is not None and winner['rmse_deg'] is not None and
                           abs(rms - winner['rmse_deg']) <= tolerance_deg + 1e-11)
        if r['comparable']:
            comparable.append(r)
    spans = []
    nominal = runs[0]['start_values']
    if enabled and len(comparable) >= 2:
        for i, p in enumerate(params):
            values = [r['values'][i] for r in comparable]
            shift = max(abs(r['start_values'][i] - nominal[i]) for r in runs)
            floor = 1e-8 * max(abs(nominal[i]), 1. if p.path.endswith('thickness_nm') else .05)
            threshold = max(.1 * shift, floor)
            spans.append(dict(path=p.path, lower=min(values), upper=max(values), threshold=threshold,
                              varies=max(values)-min(values) > threshold))
    return dict(enabled=enabled, attempted=len(runs), successful=len(valid), comparable=len(comparable),
                winner=winner['number'], tolerance_deg=tolerance_deg, spans=spans, runs=runs)


def refine_solution(request, solutions, selection, cancel=None, progress=None):
    if cancel is not None and cancel.is_set():
        raise Cancelled()
    if len(request.parameters) != 2:
        raise ValueError('Für die lokale Verfeinerung zuerst eine globale X/Y-Suche durchführen.')
    if selection.solution_index >= len(solutions):
        raise ValueError('Die gewählte Ausgangslösung fehlt in diesem Fit.')
    source = solutions[selection.solution_index]
    if selection.alias_index >= source['alias_count']:
        raise ValueError('Diese Wiederholung liegt außerhalb der Periodenfamilie.')

    extras = [Parameter(path=p.path, lower=p.lower, upper=p.upper, scale='linear') for p in selection.extra_parameters]
    params = [*request.parameters, *extras]
    # At zero the global log1p grid for k gives an almost-flat numerical derivative.
    local_params = [p.model_copy(update={'scale': 'linear'}) if p.lower == 0 else p for p in params]
    local = LocalFitRequest(**dict(request, parameters=local_params))
    model = request.model.model_dump()
    xy = family_values(request.parameters, source, selection.alias_index)
    source_values = [*xy, *(get(model, p.path) for p in extras)]
    starts = list(xy)
    for p, item, original in zip(extras, selection.extra_parameters, source_values[2:]):
        v = original if item.start is None else item.start
        if not p.lower <= v <= p.upper:
            raise ValueError(f'Der Startwert für {parameter_symbol(model, p.path)} muss innerhalb der lokalen Grenzen liegen.')
        starts.append(v)

    obj = Objective(local, cancel)
    points = list(_starting_points(obj, starts, selection.check_stability))
    (source_q, source_rms), (start_q, start_rms) = _scores(obj, [source_values, starts])
    runs = []
    for number, (i, seed) in enumerate(points, 1):
        if obj.cancel.is_set():
            raise Cancelled()
        if progress:
            progress(number, len(points))
        run = dict(number=number, changed_path=params[i].path if i is not None else None, start_values=seed)
        try:
            run.update(_solve_start(obj, seed))
        except (ValueError, np.linalg.LinAlgError) as exc:
            run['error'] = str(exc)
        runs.append(run)
    valid = [r for r in runs if 'values' in r]
    if not valid:
        raise ValueError(f'Keiner der {len(runs)} lokalen Starts ergab ein bestätigtes Minimum. ' + runs[0]['error'])
    winner = min(valid, key=lambda r: r['q'])
    # For differences within floating-point round-off prefer the earliest start.
    tie = 64 * np.finfo(float).eps * max(abs(winner['q']), 1e-12)
    winner = next(r for r in valid if r['q'] <= winner['q'] + tie)
    values = winner['values']
    stability = _stability(runs, winner, params, request.equivalence_deg, selection.check_stability)

    if obj.cancel.is_set():
        raise Cancelled()
    sensitivity = parameter_uncertainty(obj, values)
    rank = sensitivity['sensitivity_rank']
    angle_count, count = len(obj.obs.geometry_angles), len(params)
    geometry_limit = 2 * angle_count
    warnings = []
    if count > geometry_limit:
        geometry = 'Ein Messwinkel liefert' if angle_count == 1 else f'{angle_count} verschiedene Messwinkel liefern'
        warnings.append(f'Der Fit ist unterbestimmt. {geometry} bei einer Wellenlänge '
                        f'höchstens {geometry_limit} unabhängige Messgrößen für {count} freie Parameter. '
                        'Wiederholungen am selben Winkel liefern dieselbe Geometrie.')
    elif count == geometry_limit:
        warnings.append('Alle unabhängig verfügbaren Winkelmittelwerte werden zum Bestimmen der Parameter benötigt. '
                        'Für eine zusätzliche Prüfung der Modellpassung bleibt bei vollem Rang kein Freiheitsgrad.')
    if rank < count:
        warnings.append(f'Die lokalen Empfindlichkeiten haben Rang {rank} von {count}. '
                        'Andere Wertekombinationen können ähnlich gut passen.')
    elif sensitivity['weak']:
        warnings.append('Bei vollem numerischem Rang ist die lokale Empfindlichkeit in mindestens einer Richtung sehr gering. '
                        'Einzelne Parameterwerte können stark voneinander abhängen.')
    coupled_pairs = sensitivity.get('coupled_pairs', [])
    if coupled_pairs:
        names = [' / '.join(parameter_symbol(model, path) for path in pair['paths']) for pair in coupled_pairs]
        warnings.append('Starke lokale Kopplung bei ' + ', '.join(names) + '. Änderungen dieser Parameter können sich gegenseitig kompensieren.')
    boundaries = []
    for i, (p, value) in enumerate(zip(params, obj.encode(values)[0])):
        if min(value, 1 - value) > 1e-6:
            continue
        side = 'lower' if value < .5 else 'upper'
        physical_zero = side == 'lower' and p.lower == 0
        boundaries.append(dict(path=p.path, side=side, physical_zero=physical_zero))
        limit = ('physikalischen Nullgrenze' if physical_zero else
                 ('lokalen ' if i >= 2 else 'globalen ') + ('Untergrenze' if side == 'lower' else 'Obergrenze'))
        warnings.append(f'{parameter_symbol(model, p.path)} liegt an der {limit}.')
    varying = [parameter_symbol(model, s['path']) for s in stability['spans'] if s['varies']]
    if varying:
        warnings.append('Ähnlich gute Starts führen zu unterschiedlichen Fitwerten für ' + ', '.join(varying) + '.')
    if len(valid) < len(runs):
        warnings.append(f'{len(runs)-len(valid)} von {len(runs)} Starts lieferten kein bestätigtes Minimum.')
    for p, value in zip(params, values):
        put(model, p.path, value)
    return dict(kind='local_xyz' if count == 3 else 'local_multi',
                origin=dict(rank=source['rank'], member=selection.alias_index + 1 if source['periodic'] else None),
                parameters=[parameter_details(model, p) for p in params],
                source_values=source_values, source_q=source_q, source_rmse_deg=source_rms,
                start_values=starts, start_q=start_q, start_rmse_deg=start_rms,
                values=values, q=winner['q'], rmse_deg=winner['rmse_deg'], stability=stability,
                angle_count=angle_count, geometry_limit=geometry_limit, sensitivity_rank=rank, weak=sensitivity['weak'],
                coupled_pairs=coupled_pairs, boundaries=boundaries, warnings=warnings,
                curve=comparison_curve(model, request.parameters, values[:2], obj.obs.geometry_angles))
