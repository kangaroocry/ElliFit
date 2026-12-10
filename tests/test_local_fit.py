import copy

import numpy as np
import pytest
from fastapi.testclient import TestClient

from ellifit import server
from ellifit.core import FitRequest, Model, Objective, period, simulate, solve, wrap


PATHS = ['layers.0.thickness_nm', 'layers.0.n', 'layers.0.k']
TRUE = [118., 1.46, .02]
SELECTION = dict(solution_index=0, alias_index=0, path=PATHS[2], lower=0., upper=.06)


def measurements(model, angles, values):
    d, p = simulate(model.model_dump(), angles, [values], PATHS)
    return [dict(id=str(i), angle=a, delta=d[0, i], psi=p[0, i]) for i, a in enumerate(angles)]


@pytest.fixture(scope='module')
def global_fit():
    model = Model()
    request = FitRequest(model=model, measurements=measurements(model, [55., 70., 76.], TRUE),
                         parameters=[dict(path=PATHS[0], lower=106, upper=142), dict(path=PATHS[1], lower=1.34, upper=1.52)],
                         bootstrap_samples=0, quality='quick')
    return request, solve(request)


def completed(monkeypatch, req, result):
    monkeypatch.setattr(server, 'JOBS', {'case':dict(status='completed', request=req, result=result)})
    return TestClient(server.app)


def test_joint_fit_recovers_all_three_parameters_and_preserves_global_slice(global_fit, monkeypatch):
    req, result = global_fit
    before = copy.deepcopy(result)
    client = completed(monkeypatch, req, result)
    response = client.post('/api/jobs/case/local-fit', json=SELECTION)
    assert response.status_code == 200, response.text
    fit = response.json()
    np.testing.assert_allclose(fit['values'], TRUE, atol=1e-8)
    assert fit['start_values'] == [*result['solutions'][0]['values'], 0.]
    assert fit['start_rmse_deg'] == pytest.approx(result['solutions'][0]['rmse_deg'])
    assert fit['start_rmse_deg'] > .25 and fit['rmse_deg'] < 1e-9
    assert fit['sensitivity_rank'] == 3 and not fit['boundaries']
    assert fit['origin'] == dict(rank=1, member=None)
    assert [p['path'] for p in fit['parameters']] == PATHS
    assert fit['curve']['mode'] == 'angle'
    for row in req.measurements:
        j = fit['curve']['x'].index(row.angle)
        assert fit['curve']['delta'][j] == pytest.approx(row.delta)
        assert fit['curve']['psi'][j] == pytest.approx(row.psi)
    assert req.model.layers[0].k == 0 and result == before


def test_local_z_upper_bound_is_reported(global_fit, monkeypatch):
    fit = completed(monkeypatch, *global_fit).post('/api/jobs/case/local-fit', json=SELECTION | {'upper':.008}).json()
    assert fit['values'][2] == pytest.approx(.008)
    assert fit['boundaries'] == [dict(path=PATHS[2], side='upper', physical_zero=False)]
    assert fit['rmse_deg'] < fit['start_rmse_deg'] and fit['q'] < fit['start_q']
    assert any('Obergrenze' in w for w in fit['warnings'])


def test_refine_thickness_of_a_different_layer(monkeypatch):
    model = Model(layers=[dict(name='Film', n=1.65, thickness_nm=40), dict(name='Oxid', n=1.46, thickness_nm=1.5)])
    paths = [*PATHS[:2], 'layers.1.thickness_nm']
    angles, truth = [48., 56., 62., 70., 76.], [42., 1.66, 2.1]
    d, p = simulate(model.model_dump(), angles, [truth], paths)
    req = FitRequest(model=model, measurements=[dict(id=str(j), angle=a, delta=d[0,j], psi=p[0,j]) for j,a in enumerate(angles)],
                     parameters=[dict(path=paths[0], lower=28, upper=55), dict(path=paths[1], lower=1.6, upper=1.71)],
                     quality='quick', bootstrap_samples=0)
    fit = completed(monkeypatch, req, solve(req)).post('/api/jobs/case/local-fit',
        json=SELECTION | dict(path=paths[2], lower=0., upper=4.)).json()
    np.testing.assert_allclose(fit['values'], truth, rtol=1e-8)
    assert fit['start_values'][2] == 1.5
    assert [p['symbol'] for p in fit['parameters']] == ['d[2]', 'n[2]', 'd[1]']


@pytest.mark.parametrize('metric,policy,weighting', [
    ('angular', 'average', 'none'), ('angular', 'repeat', 'auto'), ('stokes', 'repeat', 'none')])
def test_local_uses_original_criterion_and_reports_raw_angle_rms(global_fit, monkeypatch, metric, policy, weighting):
    req, result = global_fit
    rows = [r.model_dump() | dict(id=f'{r.id}-{i}', delta=(r.delta+dd) % 360, psi=r.psi+dp)
            for r in req.measurements for i, (dd, dp) in enumerate([(-.03,.01),(.01,.02),(.02,-.02),(0.,-.01)])]
    request = FitRequest(**dict(req, measurements=rows, metric=metric, duplicate_policy=policy, uncertainty_mode=weighting))
    fit = completed(monkeypatch, request, result).post('/api/jobs/case/local-fit', json=SELECTION).json()
    for values, q, rms in [(fit['start_values'], fit['start_q'], fit['start_rmse_deg']), (fit['values'], fit['q'], fit['rmse_deg'])]:
        # Independently pin k in a regular two-parameter problem and evaluate its objective.
        model = request.model.model_copy(deep=True)
        model.layers[0].k = values[2]
        obj = Objective(request.model_copy(update={'model':model}))
        assert obj.analysis.active == (weighting == 'auto')
        assert q == pytest.approx(obj.scalar(obj.encode(values[:2])[0]), abs=1e-12)
        d, p = simulate(model.model_dump(), [r['angle'] for r in rows], [values[:2]], PATHS[:2])
        expected = np.sqrt(np.mean(np.r_[wrap(d[0] - [r['delta'] for r in rows]), p[0] - [r['psi'] for r in rows]]**2))
        assert rms == pytest.approx(expected, abs=1e-11)


@pytest.mark.parametrize('metric', ['angular', 'stokes'])
def test_chosen_periodic_member_and_repeated_single_geometry(monkeypatch, metric):
    model = Model()
    rows = measurements(model, [70.], [118., 1.46, 0.])
    req = FitRequest(model=model, measurements=rows+[rows[0] | dict(id='b', site='B')],
                     parameters=[dict(path=PATHS[0], lower=100, upper=100000), dict(path=PATHS[1], lower=1.34, upper=1.52)],
                     metric=metric)
    t = period(model.model_dump(), PATHS[0], 70.)
    family = dict(rank=3, periodic=True, aliases=[dict(values=[118., 1.46])], alias_count=300,
                  periods=[dict(path=PATHS[0], period_nm=t)])
    fit = completed(monkeypatch, req, {'solutions':[family]}).post('/api/jobs/case/local-fit', json=SELECTION | {'alias_index':201}).json()
    assert fit['origin'] == dict(rank=3, member=202)
    assert fit['start_values'][0] == pytest.approx(118. + 201 * t)
    assert fit['sensitivity_rank'] <= 2 and fit['weak'] and fit['angle_count'] == 1
    assert any('unterbestimmt' in w for w in fit['warnings'])
    assert fit['curve']['parameter_path'] == PATHS[0]
    assert fit['curve']['point_x'] == fit['values'][0]
    assert fit['curve']['point_x'] in fit['curve']['x']


def test_invalid_local_configuration_and_global_parameter_limit(global_fit, monkeypatch):
    req, result = global_fit
    client = completed(monkeypatch, req, result)
    for patch in [{'lower':.001}, {'upper':0}, {'upper':110}, {'lower':-.01}, {'path':PATHS[0]},
                  {'path':'layers.00.n', 'lower':1., 'upper':1.6}, {'path':'layers.8.k'}, {'path':'ambient.k'}, {'alias_index':2}, {'solution_index':999}]:
        assert client.post('/api/jobs/case/local-fit', json=SELECTION | patch).status_code == 400
    body = req.model_dump()
    body['parameters'].append(dict(path=PATHS[2], lower=0., upper=.06))
    assert client.post('/api/fit', json=body).status_code == 422
    server.JOBS['case']['request'] = req.model_copy(update={'parameters':req.parameters[:1]})
    assert client.post('/api/jobs/case/local-fit', json=SELECTION).status_code == 400
    server.JOBS['case']['status'] = 'running'
    assert client.post('/api/jobs/case/local-fit', json=SELECTION).status_code == 409
