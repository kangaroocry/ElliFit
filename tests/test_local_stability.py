"""Regression cases for bounded multi-parameter refinements and their start-value diagnostic."""
import json
import threading

import numpy as np
import pytest
from fastapi.testclient import TestClient

from ellifit import local_fit, server
from ellifit.core import Cancelled, FitRequest, Model, Objective, Parameter, longitudinal, simulate


def problem(identical=False, angles=(43., 50., 56., 62., 68., 71., 76., 82.)):
    if identical:
        model = Model(layers=[dict(name='Film A', n=1.6, thickness_nm=40), dict(name='Film B', n=1.6, thickness_nm=60)])
        paths = ['layers.0.thickness_nm', 'layers.1.thickness_nm', 'substrate.n', 'substrate.k']
        truth = [40., 60., 3.8, .05]
        starts = [40., 60., 3.78, .048]
        bounds = [(20, 60), (40, 80), (3.4, 4.2), (.01, .1)]
    else:
        model = Model(layers=[dict(name='Film A', n=1.67, k=.025, thickness_nm=86),
                              dict(name='Film B', n=2.24, k=.06, thickness_nm=159)])
        paths = ['layers.0.thickness_nm', 'layers.1.thickness_nm', 'layers.0.n', 'layers.0.k', 'layers.1.n', 'layers.1.k']
        truth = [86., 159., 1.67, .025, 2.24, .06]
        starts = [87., 158., 1.66, .026, 2.23, .058]
        bounds = [(70, 102), (140, 176), (1.60, 1.72), (.005, .04), (2.15, 2.35), (.02, .09)]
    d, p = simulate(model.model_dump(), angles, [truth], paths)
    request = FitRequest(model=model, measurements=[dict(id=str(j), angle=a, delta=d[0,j], psi=p[0,j]) for j,a in enumerate(angles)],
                         parameters=[dict(path=path, lower=l, upper=u) for path,(l,u) in zip(paths[:2], bounds[:2])])
    source = dict(rank=2, aliases=[dict(values=starts[:2])], alias_count=1, periodic=False)
    config = local_fit.LocalFitInput(solution_index=0, alias_index=0, extra_parameters=[
        dict(path=path, lower=l, upper=u, start=v) for path,(l,u),v in zip(paths[2:], bounds[2:], starts[2:])])
    return request, [source], config, truth


@pytest.mark.parametrize('additional', [1, 2, 3, 4])
def test_distinct_layers_converge_and_source_is_preserved(additional):
    req, sources, config, truth = problem()
    config.extra_parameters = config.extra_parameters[:additional]
    before = req.model.model_dump()
    progress = []
    fit = local_fit.refine_solution(req, sources, config, progress=lambda n, total: progress.append((n,total)))
    count = 2 + additional
    s = fit['stability']
    np.testing.assert_allclose(fit['values'], truth[:count], rtol=1e-8)
    np.testing.assert_allclose(fit['source_values'], [87., 158., *truth[2:count]])
    assert fit['start_values'] != fit['source_values']
    assert fit['start_rmse_deg'] != pytest.approx(fit['source_rmse_deg'])
    assert fit['rmse_deg'] < 1e-9 and fit['sensitivity_rank'] == count
    assert s['successful'] == s['comparable'] == s['attempted'] == 1+2*count
    assert not any(span['varies'] for span in s['spans'])
    assert progress == [(n,s['attempted']) for n in range(1,s['attempted']+1)]
    assert req.model.model_dump() == before and sources[0]['aliases'][0]['values'] == [87.,158.]
    assert s['runs'][s['winner']-1]['values'] == fit['values']
    for run in s['runs'][1:]:
        assert sum(a != b for a,b in zip(run['start_values'], fit['start_values'])) == 1


def test_identical_layers_reveal_only_total_thickness():
    req, sources, config, _ = problem(identical=True)
    fit = local_fit.refine_solution(req, sources, config)
    s = fit['stability']
    assert s['comparable'] == s['attempted'] == 9
    assert fit['sensitivity_rank'] == 3 and fit['weak']
    assert [r['path'] for r in s['spans'] if r['varies']] == ['layers.0.thickness_nm', 'layers.1.thickness_nm']
    for run in s['runs']:
        assert sum(run['values'][:2]) == pytest.approx(100., abs=1e-7)
        assert run['rmse_deg'] < 1e-8
    assert any('d[2], d[1]' in w for w in fit['warnings'])


def test_user_start_may_exclude_original_model_and_boundaries_beyond_third_parameter():
    req, sources, config, _ = problem()
    config.extra_parameters[-1] = local_fit.LocalParameterInput(path='layers.1.k', start=.059, lower=.055, upper=.0595)
    config.check_stability = False
    fit = local_fit.refine_solution(req, sources, config)
    assert fit['source_values'][-1] == .06 and fit['start_values'][-1] == .059
    assert fit['values'][-1] == pytest.approx(.0595, abs=1e-9)
    assert any(b['path'] == 'layers.1.k' and b['side'] == 'upper' for b in fit['boundaries'])
    assert any('k[1]' in w and 'lokalen Obergrenze' in w for w in fit['warnings'])
    assert fit['stability']['attempted'] == 1 and not fit['stability']['spans']


@pytest.mark.parametrize('angles,phrase', [((60., 60., 70., 70.),'unterbestimmt'),
                                         ((52., 61., 74.),'Freiheitsgrad')])
def test_rank_limits_use_unique_angles(angles, phrase):
    req, sources, config, _ = problem(angles=angles)
    config.check_stability = False
    fit = local_fit.refine_solution(req, sources, config)
    assert fit['geometry_limit'] == 2*len(set(angles))
    assert fit['sensitivity_rank'] <= fit['geometry_limit']
    assert any(phrase in w for w in fit['warnings'])


def test_partial_failure_and_cancel(monkeypatch):
    req, source, config, _ = problem(identical=True)
    original = local_fit._solve_start
    def fail_primary(obj, seed):
        if seed[:2] == [40., 60.]:
            raise ValueError('Kein bestätigtes Minimum.')
        return original(obj, seed)
    monkeypatch.setattr(local_fit, '_solve_start', fail_primary)
    fit = local_fit.refine_solution(req, source, config)
    s = fit['stability']
    assert 'error' in s['runs'][0] and s['winner'] > 1 and s['successful'] == 4
    assert any('5 von 9' in w for w in fit['warnings'])
    cancel = threading.Event()
    with pytest.raises(Cancelled):
        local_fit.refine_solution(req, source, config, cancel, lambda *args: cancel.set())


def test_undefined_rms_and_distinct_rms_do_not_imply_stability():
    req, _, _, _ = problem()
    runs = [dict(number=i+1, values=[1., 2.], start_values=[1.,2.], q=q, rmse_deg=rms)
            for i,(q,rms) in enumerate([(0.,None),(1.,1.),(2.,1.04)])]
    s = local_fit._stability(runs, runs[0], req.parameters, .01, True)
    assert s['comparable'] == 0 and not s['spans']
    s = local_fit._stability(runs, runs[1], req.parameters, .01, True)
    assert s['comparable'] == 1 and not s['spans']


def test_starts_stay_local_in_optical_phase_at_high_orders_and_include_exact_zero():
    model = Model(layers=[dict(n=1.54, k=0, thickness_nm=65000)])
    paths = ['layers.0.thickness_nm', 'layers.0.n', 'layers.0.k']
    limits = [(1., 1e5), (1., 2.), (0., .1)]
    params = [Parameter(path=p, lower=a, upper=b, scale='linear') for p,(a,b) in zip(paths, limits)]
    rows = [dict(id=str(a), angle=a, delta=120., psi=20.) for a in [50., 70.]]
    obj = Objective(local_fit.LocalFitRequest(model=model, measurements=rows, parameters=params))
    start = [65000., 1.54, 0.]
    seeds = list(local_fit._starting_points(obj, start, True))
    assert len(seeds) == 6 and seeds[0] == (None, start)
    tangent = np.sin(np.deg2rad(obj.obs.geometry_angles))
    optical = lambda d,n,k: d * longitudinal(complex(n,k), tangent)
    for i, seed in seeds[1:]:
        assert seed[i] != start[i] and all(a <= v <= b for v,(a,b) in zip(seed, limits))
        assert max(abs(optical(*seed)-optical(*start))) <= model.wavelength_nm / 40


def test_api_parameter_limit_duplicate_and_progress(monkeypatch):
    req, sources, config, _ = problem()
    monkeypatch.setattr(server, 'JOBS', {'case':dict(status='completed', request=req, result={'solutions':sources})})
    client = TestClient(server.app)
    api = '/api/jobs/case/local-fit'
    body = config.model_dump()
    extras = body['extra_parameters']
    for invalid in [[], [*extras, extras[0]]]:
        assert client.post(api, json=body | dict(extra_parameters=invalid)).status_code == 422
    for invalid in [[extras[0], extras[0] | dict(path='layers.00.n')], [extras[0] | dict(start=2.)],
                    [extras[0] | dict(path='layers.5.k')], [extras[0] | dict(path='layers.1.thickness_nm')]]:
        assert client.post(api, json=body | dict(extra_parameters=invalid)).status_code == 400
    response = client.post(api+'/stream', json=body | dict(extra_parameters=extras[:1]))
    assert response.status_code == 200 and 'ndjson' in response.headers['content-type']
    events = [json.loads(line) for line in response.text.splitlines()]
    assert events[:-1] == [dict(step=i, total=7) for i in range(1,8)]
    assert events[-1]['result']['stability']['successful'] == 7
    response = client.post(api+'/stream', json=body | dict(extra_parameters=[extras[0] | dict(start=4.)]))
    assert 'Startwert' in response.json()['error']
