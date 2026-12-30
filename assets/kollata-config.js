/* AILINK — Kollata run configurator.
   Builds a run profile from the form and renders it as YAML.
   Entirely client-side: nothing is sent anywhere, and no API key is ever
   entered on this page. The key belongs in the operator's own environment.

   Convention follows assets/ailink.js: this file defines no translations of
   its own; label text lives in the page and in i18n-kollata-start.js. */
(function () {
  'use strict';

  /* ---- agent catalogue -------------------------------------------------
     Each entry mirrors the manifest an agent declares at registration.
     max_level is enforced by the engine, not by the grader: a prediction
     agent physically cannot emit an experimental evidence level.          */
  var AGENTS = [
    { id: 'A1', group: 'A', platform: 'RCSB PDB / PDBe',        max: 'L2', cred: false },
    { id: 'A2', group: 'A', platform: 'SAbDab',                 max: 'L2', cred: false },
    { id: 'A3', group: 'A', platform: 'Foldseek',               max: 'L1', cred: false },
    { id: 'A4', group: 'A', platform: 'AlphaFold DB',           max: 'L0', cred: false },
    { id: 'A5', group: 'A', platform: 'ConSurf',                max: 'L1', cred: false },
    { id: 'B1', group: 'B', platform: 'UniProt',                max: 'L1', cred: false },
    { id: 'B2', group: 'B', platform: 'NCBI Influenza + BLAST', max: 'L1', cred: false },
    { id: 'B3', group: 'B', platform: 'BV-BRC',                 max: 'L1', cred: false },
    { id: 'B4', group: 'B', platform: 'Nextstrain / Nextclade', max: 'L1', cred: false },
    { id: 'B5', group: 'B', platform: 'GISAID EpiFlu',          max: 'L1', cred: true  },
    { id: 'C1', group: 'C', platform: 'IEDB',                   max: 'L7', cred: false },
    { id: 'C2', group: 'C', platform: 'Vaxign2',                max: 'L0', cred: false },
    { id: 'D1', group: 'D', platform: 'ClinicalTrials + ICTRP', max: 'L9', cred: false },
    { id: 'D2', group: 'D', platform: 'PubMed / Europe PMC',    max: 'L9', cred: false }
  ];

  /* Profiles decide the ladder and the coordinate normaliser. Everything
     domain-specific lives here; the engine itself knows none of it. */
  var PROFILES = {
    'influenza-bnab': {
      ladder: 'vaccine-antibody-L0-L9',
      normaliser: 'h3-residue-numbering',
      agents: ['A1', 'A2', 'A3', 'A4', 'A5', 'B1', 'B2', 'B3', 'B4', 'B5', 'C1', 'C2', 'D1', 'D2']
    },
    'generic-lifesci': {
      ladder: 'generic-L0-L9',
      normaliser: 'uniprot-canonical',
      agents: ['A1', 'A4', 'B1', 'D1', 'D2']
    }
  };

  function $(id) { return document.getElementById(id); }

  function esc(value) {
    /* YAML-safe single-quoted scalar. */
    return "'" + String(value).replace(/'/g, "''") + "'";
  }

  function selectedAgents() {
    return AGENTS.filter(function (a) {
      var box = $('agent_' + a.id);
      return box && box.checked;
    });
  }

  function renderAgentList() {
    var host = $('agentList');
    if (!host) return;
    var groups = { A: 'agentgrp_a', B: 'agentgrp_b', C: 'agentgrp_c', D: 'agentgrp_d' };
    var html = '';
    Object.keys(groups).forEach(function (g) {
      html += '<div class="agent-group"><h4 data-i18n="' + groups[g] + '"></h4>';
      AGENTS.filter(function (a) { return a.group === g; }).forEach(function (a) {
        html += '<label class="agent-row">' +
          '<input type="checkbox" id="agent_' + a.id + '" value="' + a.id + '" checked>' +
          '<span class="agent-id">' + a.id + '</span>' +
          '<span class="agent-plat">' + a.platform + '</span>' +
          '<span class="agent-max">&le; ' + a.max + '</span>' +
          (a.cred ? '<span class="agent-cred" data-i18n="needs_cred"></span>' : '') +
          '</label>';
      });
      html += '</div>';
    });
    host.innerHTML = html;
    host.querySelectorAll('input[type=checkbox]').forEach(function (box) {
      box.addEventListener('change', build);
    });
  }

  function applyProfile() {
    var p = PROFILES[$('profile').value];
    if (!p) return;
    AGENTS.forEach(function (a) {
      var box = $('agent_' + a.id);
      if (box) box.checked = p.agents.indexOf(a.id) !== -1;
    });
    build();
  }

  function build() {
    var profileKey = $('profile').value;
    var p = PROFILES[profileKey];
    var agents = selectedAgents();
    var claim = ($('claim').value || '').trim();
    var floor = $('floor').value;
    var provider = $('provider').value;
    var model = ($('model').value || '').trim();

    var lines = [];
    lines.push('# Kollata run profile');
    lines.push('# Generated at ailink.ca/kollata/start/ — edit freely before running.');
    lines.push('# No API key appears in this file. Kollata reads yours from the');
    lines.push('# environment or your OS credential store at run time.');
    lines.push('');
    lines.push('kollata_profile_version: 1');
    lines.push('profile: ' + esc(profileKey));
    lines.push('');
    lines.push('hypothesis: >-');
    var body = claim || '(state one checkable claim here)';
    body.split('\n').forEach(function (l) { lines.push('  ' + l.trim()); });
    lines.push('');
    lines.push('scope:');
    lines.push('  antigen: ' + esc(($('antigen').value || '').trim() || 'unspecified'));
    lines.push('  subtypes: ' + esc(($('subtypes').value || '').trim() || 'unspecified'));
    lines.push('  hosts: ' + esc(($('hosts').value || '').trim() || 'unspecified'));
    lines.push('');
    lines.push('grading:');
    lines.push('  ladder: ' + esc(p.ladder));
    lines.push('  evidence_floor: ' + esc(floor));
    lines.push('  replicates: 3            # disagreement escalates to human review');
    lines.push('  require_evidence_sentences: true');
    lines.push('');
    lines.push('normaliser:');
    lines.push('  scheme: ' + esc(p.normaliser));
    lines.push('  on_unmappable: ' + esc('exclude_and_report'));
    lines.push('');
    lines.push('llm:');
    lines.push('  provider: ' + esc(provider));
    lines.push('  model: ' + esc(model || 'set-your-model-id'));
    lines.push('  temperature: 0');
    lines.push('  key_source: ' + esc('env:KOLLATA_LLM_KEY'));
    lines.push('');
    lines.push('agents:');
    if (!agents.length) {
      lines.push('  []  # no agent selected — the run would have zero coverage');
    } else {
      agents.forEach(function (a) {
        lines.push('  - id: ' + a.id);
        lines.push('    platform: ' + esc(a.platform));
        lines.push('    max_evidence_level: ' + esc(a.max));
        if (a.cred) lines.push('    requires_credential: true');
      });
    }
    lines.push('');
    lines.push('provenance:');
    lines.push('  archive_raw_payloads: true');
    lines.push('  hash: ' + esc('sha256'));
    lines.push('');
    lines.push('report:');
    lines.push('  formats: [html, json, csv]');
    lines.push('  context_declaration: true');

    var yaml = lines.join('\n');
    $('yamlOut').textContent = yaml;

    /* Coverage preview: the figure the report will carry on its first page. */
    var cred = agents.filter(function (a) { return a.cred; }).length;
    $('covCount').textContent = agents.length + ' / ' + AGENTS.length;
    $('covNote').textContent = cred
      ? (cred + ' ' + (window.AILINK ? window.AILINK.t('cov_cred') : 'need a credential'))
      : (window.AILINK ? window.AILINK.t('cov_open') : 'all open access');
    return yaml;
  }

  function copyYaml() {
    var text = $('yamlOut').textContent;
    navigator.clipboard.writeText(text).then(function () {
      if (window.AILINK) window.AILINK.toast(window.AILINK.t('copied'), 'ok');
    }, function () {
      if (window.AILINK) window.AILINK.toast(window.AILINK.t('copy_failed'));
    });
  }

  function downloadYaml() {
    var blob = new Blob([$('yamlOut').textContent], { type: 'text/yaml' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'kollata-run.yaml';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  document.addEventListener('DOMContentLoaded', function () {
    if (!$('yamlOut')) return;
    renderAgentList();
    ['claim', 'antigen', 'subtypes', 'hosts', 'floor', 'provider', 'model']
      .forEach(function (id) {
        var el = $(id);
        if (el) el.addEventListener('input', build);
        if (el && el.tagName === 'SELECT') el.addEventListener('change', build);
      });
    $('profile').addEventListener('change', applyProfile);
    $('copyBtn').addEventListener('click', copyYaml);
    $('dlBtn').addEventListener('click', downloadYaml);
    /* Re-apply translations to the agent rows this script injected. */
    document.addEventListener('ailink:lang', function () {
      if (window.AILINK) build();
    });
    applyProfile();
  });
})();
